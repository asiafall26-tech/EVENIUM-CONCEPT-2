"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import {
  SupportAttachment,
  SupportTicketStatus,
  encodeSupportMessage,
  decodeSupportTicket,
  normalizeSupportStatus,
} from "@/lib/support/supportPayload";
import {
  notifyAdminsNewSupportTicket,
  notifyAdminsSupportConfirmation,
  notifyUserSupportStatusChanged,
} from "@/lib/notifications/notifyTargetUser";

export type { SupportAttachment, SupportTicketStatus };

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "placeholder-key";
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function createSupportTicket(
  userId: string,
  subject: string,
  message: string,
  attachments?: SupportAttachment[],
  audioUrl?: string,
  audioDuration?: number
) {
  if (!userId || !subject || (!message && !audioUrl && (!attachments || attachments.length === 0))) {
    return { error: "Un sujet et un message, une note vocale ou une pièce jointe sont requis." };
  }

  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const encodedMessage = encodeSupportMessage(
    message || "Message vocal support",
    attachments,
    audioUrl,
    audioDuration,
    { updatedAt: now }
  );

  try {
    const payloadWithColumns: any = {
      user_id: userId,
      subject,
      message: encodedMessage,
      status: "en attente",
      attachments: attachments && attachments.length > 0 ? attachments : null,
      audio_url: audioUrl || null,
      audio_duration: audioDuration || null,
    };

    let { error } = await admin.from("support_tickets").insert(payloadWithColumns);

    if (error && (error.code === "42703" || error.message?.includes("column") || error.message?.includes("schema"))) {
      const fallbackResult = await admin.from("support_tickets").insert({
        user_id: userId,
        subject,
        message: encodedMessage,
        status: "en attente",
      });
      error = fallbackResult.error;
    }

    if (error) {
      if (error.code === "42P01") {
        return { error: "La table 'support_tickets' n'existe pas encore dans Supabase." };
      }
      throw error;
    }

    // Notifier tous les admins en temps réel (push + message dans la boîte support si dispo)
    try {
      const { data: userProf } = await admin
        .from("profiles")
        .select("full_name")
        .eq("id", userId)
        .maybeSingle();
      const userName = userProf?.full_name || "Un utilisateur";
      await notifyAdminsNewSupportTicket(userName, subject);
    } catch {
      // Ne jamais bloquer la création du ticket
    }

    revalidatePath("/admin/support");
    return { success: true };
  } catch (error: any) {
    console.error("Erreur createSupportTicket:", error);
    return { error: error.message };
  }
}

export async function getSupportTickets() {
  const admin = getSupabaseAdmin();
  const { data: tickets, error: ticketsError } = await admin
    .from("support_tickets")
    .select("*")
    .order("created_at", { ascending: false });

  if (ticketsError) {
    console.error("Erreur getSupportTickets:", ticketsError);
    return { data: [], error: ticketsError.message };
  }

  if (!tickets || tickets.length === 0) {
    return { data: [], error: null };
  }

  const userIds = [...new Set(tickets.map((t) => t.user_id))];
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name, email, role")
    .in("id", userIds);

  const profileMap = (profiles || []).reduce((acc: any, p) => {
    acc[p.id] = p;
    return acc;
  }, {});

  const enrichedTickets = tickets.map((t) => {
    const decoded = decodeSupportTicket(t);
    return {
      ...decoded,
      profiles: profileMap[t.user_id] || null,
    };
  });

  return { data: enrichedTickets, error: null };
}

export async function updateTicketStatus(
  ticketId: string,
  status: SupportTicketStatus | string,
  adminNote?: string
) {
  const admin = getSupabaseAdmin();
  const normalizedStatus = normalizeSupportStatus(status);

  const { data: ticketData, error: fetchErr } = await admin
    .from("support_tickets")
    .select("*")
    .eq("id", ticketId)
    .single();

  if (fetchErr || !ticketData) {
    return { error: fetchErr?.message || "Ticket introuvable." };
  }

  const decoded = decodeSupportTicket(ticketData);
  const nextNote = adminNote !== undefined ? (adminNote.trim() || null) : decoded.adminNote;
  const now = new Date().toISOString();

  // Si le support repasse le ticket en résolu, réinitialiser la confirmation client pour lui permettre de valider
  const nextConfirmation =
    normalizedStatus === "résolu"
      ? null
      : decoded.clientConfirmation;

  const updatedEncodedMessage = encodeSupportMessage(
    decoded.cleanMessage || "",
    decoded.attachments,
    decoded.audioUrl || undefined,
    decoded.audioDuration || undefined,
    {
      adminNote: nextNote,
      clientConfirmation: nextConfirmation,
      clientConfirmationNote: normalizedStatus === "résolu" ? null : decoded.clientConfirmationNote,
      clientConfirmedAt: normalizedStatus === "résolu" ? null : decoded.clientConfirmedAt,
      updatedAt: now,
    }
  );

  const { error } = await admin
    .from("support_tickets")
    .update({
      status: normalizedStatus,
      message: updatedEncodedMessage,
    })
    .eq("id", ticketId);

  if (error) {
    return { error: error.message };
  }

  // Notifier le client en temps réel dès qu'on passe "en cours de résolution" ou "résolu"
  if (normalizedStatus === "en cours de résolution" || normalizedStatus === "résolu") {
    try {
      const [{ data: adminData }, { data: userProf }] = await Promise.all([
        admin.from("profiles").select("id").eq("role", "admin").limit(1).maybeSingle(),
        admin.from("profiles").select("full_name").eq("id", ticketData.user_id).maybeSingle(),
      ]);

      const recipientName = userProf?.full_name ? `Bonjour ${userProf.full_name},\n\n` : "Bonjour,\n\n";
      const noteBlock = nextNote ? `\n\nMessage du support : « ${nextNote} »` : "";

      const messageBody =
        normalizedStatus === "résolu"
          ? `${recipientName}Votre réclamation concernant « ${ticketData.subject} » a été traitée et marquée comme résolue par notre équipe support.${noteBlock}\n\nRendez-vous dans « Support & Réclamations » pour nous confirmer si le problème est bien résolu ou nous indiquer s'il persiste.`
          : `${recipientName}Votre réclamation concernant « ${ticketData.subject} » est actuellement en cours de résolution par notre équipe support.${noteBlock}\n\nNous vous tiendrons informé(e) dès que le traitement sera terminé.`;

      if (adminData?.id) {
        await admin.from("messages").insert({
          sender_id: adminData.id,
          receiver_id: ticketData.user_id,
          content: messageBody,
        });
      }

      await notifyUserSupportStatusChanged(ticketData.user_id, ticketData.subject, normalizedStatus, nextNote);
    } catch (notifyErr) {
      console.warn("Notification statut support échouée:", notifyErr);
    }
  }

  revalidatePath("/admin/support");
  revalidatePath("/dashboard");
  revalidatePath("/prestataire");
  return { success: true, status: normalizedStatus };
}

/**
 * Permet au client (ou prestataire) de confirmer si son problème est bien résolu ou non,
 * et notifie immédiatement le support client en temps réel.
 */
export async function confirmSupportResolution(
  ticketId: string,
  userId: string,
  resolved: boolean,
  note?: string
) {
  if (!ticketId || !userId) {
    return { error: "Paramètres manquants." };
  }

  const admin = getSupabaseAdmin();
  const { data: ticketData, error: fetchErr } = await admin
    .from("support_tickets")
    .select("*")
    .eq("id", ticketId)
    .single();

  if (fetchErr || !ticketData) {
    return { error: "Demande introuvable." };
  }
  if (ticketData.user_id !== userId) {
    return { error: "Action non autorisée." };
  }

  const decoded = decodeSupportTicket(ticketData);
  const now = new Date().toISOString();
  const cleanNote = note?.trim() || null;

  const nextStatus: SupportTicketStatus = resolved ? "résolu" : "en cours de résolution";
  const updatedEncodedMessage = encodeSupportMessage(
    decoded.cleanMessage || "",
    decoded.attachments,
    decoded.audioUrl || undefined,
    decoded.audioDuration || undefined,
    {
      adminNote: decoded.adminNote,
      clientConfirmation: resolved ? "confirmed" : "rejected",
      clientConfirmationNote: cleanNote,
      clientConfirmedAt: now,
      updatedAt: now,
    }
  );

  const { error } = await admin
    .from("support_tickets")
    .update({
      status: nextStatus,
      message: updatedEncodedMessage,
    })
    .eq("id", ticketId);

  if (error) {
    return { error: error.message };
  }

  // Notifier l'équipe support en temps réel (messagerie + push)
  try {
    const [{ data: admins }, { data: userProf }] = await Promise.all([
      admin.from("profiles").select("id").eq("role", "admin"),
      admin.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    ]);

    const userName = userProf?.full_name || "Le client";
    const noteText = cleanNote ? `\nPrécision : « ${cleanNote} »` : "";
    const msgContent = resolved
      ? `✅ Confirmation client (${userName}) — Le problème « ${ticketData.subject} » est bien résolu.${noteText}`
      : `⚠️ Retour client (${userName}) — Le problème « ${ticketData.subject} » n'est pas encore résolu et a été remis en cours de résolution.${noteText}`;

    const primaryAdmin = admins?.[0];
    if (primaryAdmin?.id) {
      await admin.from("messages").insert({
        sender_id: userId,
        receiver_id: primaryAdmin.id,
        content: msgContent,
      });
    }

    await notifyAdminsSupportConfirmation(userName, ticketData.subject, resolved, cleanNote);
  } catch (notifyErr) {
    console.warn("Notification confirmation client échouée:", notifyErr);
  }

  revalidatePath("/admin/support");
  revalidatePath("/dashboard");
  revalidatePath("/prestataire");
  return { success: true, status: nextStatus, confirmed: resolved };
}

export async function getUserSupportTickets(userId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from("support_tickets")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erreur getUserSupportTickets:", error);
    return { data: [], error: error.message };
  }

  return { data: (data || []).map(decodeSupportTicket), error: null };
}
