import { sendPushToUser } from "@/lib/notifications/serverPush";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { parseMediaMessage } from "@/lib/messaging/mediaPayload";

/**
 * Service centralisé pour envoyer des notifications push natives directement
 * à la personne concernée (client, prestataire, admin) même si son application est fermée.
 */

export async function notifyNewMessage(receiverId: string, senderId: string, content: string) {
  if (!receiverId) return;
  try {
    const admin = getSupabaseAdmin();
    const { data: sender } = await admin.from("profiles").select("full_name, role").eq("id", senderId).maybeSingle();
    const { data: receiver } = await admin.from("profiles").select("role").eq("id", receiverId).maybeSingle();

    const senderName = sender?.role === "admin" ? "Support Evenium" : (sender?.full_name || "Evenium");
    const targetUrl = receiver?.role === "prestataire"
      ? "/prestataire/messages"
      : receiver?.role === "admin"
      ? "/admin/messages"
      : "/dashboard/messages";

    let preview = content;
    const parsed = parseMediaMessage(content);
    if (parsed.isMedia && parsed.media) {
      if (parsed.media.mediaType === "audio") preview = "🎤 Note vocale reçue";
      else if (parsed.media.mediaType === "image") preview = "📷 Photo partagée" + (parsed.media.text ? ` : ${parsed.media.text}` : "");
      else if (parsed.media.mediaType === "video") preview = "🎥 Vidéo partagée" + (parsed.media.text ? ` : ${parsed.media.text}` : "");
      else if (parsed.media.mediaType === "file") preview = `📎 Document : ${parsed.media.name || "Fichier"}`;
    } else if (preview.length > 80) {
      preview = preview.substring(0, 80) + "…";
    }

    await sendPushToUser(receiverId, {
      title: `Message de ${senderName}`,
      body: preview,
      url: targetUrl,
      tag: `msg-${senderId}`,
    });
  } catch (err) {
    console.warn("Échec notification push message:", err);
  }
}

export async function notifyRevisionRequested(prestataireId: string, clientName?: string, eventName?: string, devisReference?: string) {
  if (!prestataireId) return;
  try {
    const clientText = clientName ? `L'organisateur ${clientName}` : "L'organisateur";
    const refText = devisReference ? ` pour le devis ${devisReference}` : "";
    const evText = eventName ? ` (« ${eventName} »)` : "";

    await sendPushToUser(prestataireId, {
      title: "Demande de révision de devis ✍️",
      body: `${clientText} souhaite ajuster votre proposition${refText}${evText}.`,
      url: "/prestataire/demandes",
      tag: `revision-${Date.now()}`,
    });
  } catch (err) {
    console.warn("Échec notification push demande révision:", err);
  }
}

export async function notifyNewQuoteRequest(prestataireId: string, clientName?: string, eventName?: string) {
  if (!prestataireId) return;
  try {
    const senderText = clientName ? `${clientName} vous sollicite` : "Un client vous sollicite";
    const evText = eventName ? ` pour l'événement « ${eventName} »` : "";

    await sendPushToUser(prestataireId, {
      title: "Nouvelle demande de devis reçue 🔔",
      body: `${senderText}${evText}. Consultez les détails dans votre tableau de bord.`,
      url: "/prestataire/demandes",
      tag: `demande-${Date.now()}`,
    });
  } catch (err) {
    console.warn("Échec notification push demande devis:", err);
  }
}

export async function notifyQuoteSubmitted(clientId: string, providerName?: string, amount?: string | number) {
  if (!clientId) return;
  try {
    const providerText = providerName ? `Le prestataire ${providerName}` : "Un prestataire";
    const amountText = amount ? ` (Montant : ${amount} FCFA)` : "";

    await sendPushToUser(clientId, {
      title: "Nouveau devis reçu 📄",
      body: `${providerText} a déposé un devis pour votre événement${amountText}.`,
      url: "/dashboard/devis",
      tag: `devis-${Date.now()}`,
    });
  } catch (err) {
    console.warn("Échec notification push devis reçu:", err);
  }
}

export async function notifyQuoteAccepted(prestataireId: string, clientName?: string, eventName?: string) {
  if (!prestataireId) return;
  try {
    const clientText = clientName ? `L'organisateur ${clientName}` : "L'organisateur";
    const evText = eventName ? ` pour « ${eventName} »` : "";

    await sendPushToUser(prestataireId, {
      title: "Devis validé par le client ! 🎉",
      body: `${clientText} a validé votre proposition${evText}.`,
      url: "/prestataire",
      tag: `devis-valide-${Date.now()}`,
    });
  } catch (err) {
    console.warn("Échec notification push devis validé:", err);
  }
}

export async function notifyRsvpReceived(clientId: string, guestName: string, eventName: string, eventId: string) {
  if (!clientId) return;
  try {
    await sendPushToUser(clientId, {
      title: "Confirmation d'invité (RSVP) 💌",
      body: `${guestName} a confirmé sa présence pour l'événement « ${eventName} ».`,
      url: `/dashboard/events/${eventId}/participants`,
      tag: `rsvp-${Date.now()}`,
    });
  } catch (err) {
    console.warn("Échec notification push RSVP:", err);
  }
}

/** Notifie tous les administrateurs en temps réel lorsqu'une réclamation arrive au support. */
export async function notifyAdminsNewSupportTicket(userName: string, subject: string) {
  try {
    const admin = getSupabaseAdmin();
    const { data: admins } = await admin.from("profiles").select("id").eq("role", "admin");
    if (!admins || admins.length === 0) return;

    await Promise.all(
      admins.map((a) =>
        sendPushToUser(a.id, {
          title: "Nouvelle réclamation support 🛟",
          body: `${userName || "Un utilisateur"} : « ${subject} »`,
          url: "/admin/support",
          tag: `support-new-${Date.now()}`,
        })
      )
    );
  } catch (err) {
    console.warn("Échec notification push nouveau ticket support:", err);
  }
}

/** Notifie l'utilisateur lorsque le support passe sa réclamation en cours de résolution ou résolue. */
export async function notifyUserSupportStatusChanged(
  userId: string,
  subject: string,
  status: string,
  adminNote?: string | null
) {
  if (!userId) return;
  try {
    const admin = getSupabaseAdmin();
    const { data: userProf } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
    const targetUrl = userProf?.role === "prestataire" ? "/prestataire/messages" : "/dashboard/messages";

    const s = status.toLowerCase();
    const isResolved = s === "résolu" || s === "resolu";
    const isInProgress = s.includes("cours");

    const title = isResolved
      ? "Réclamation résolue ✅"
      : isInProgress
        ? "Réclamation en cours de résolution 🛠️"
        : "Mise à jour de votre réclamation 🛟";

    const baseBody = isResolved
      ? `Votre demande « ${subject} » a été marquée résolue. Merci de confirmer si le problème est bien réglé.`
      : isInProgress
        ? `Notre équipe est en train de traiter votre demande « ${subject} ».`
        : `Le statut de votre demande « ${subject} » a été mis à jour (${status}).`;

    const body = adminNote?.trim() ? `${baseBody} — ${adminNote.trim().slice(0, 90)}` : baseBody;

    await sendPushToUser(userId, {
      title,
      body,
      url: targetUrl,
      tag: `support-status-${Date.now()}`,
    });
  } catch (err) {
    console.warn("Échec notification push statut support:", err);
  }
}

/** Notifie le support client lorsque l'utilisateur confirme ou infirme la résolution de son problème. */
export async function notifyAdminsSupportConfirmation(
  userName: string,
  subject: string,
  confirmed: boolean,
  note?: string | null
) {
  try {
    const admin = getSupabaseAdmin();
    const { data: admins } = await admin.from("profiles").select("id").eq("role", "admin");
    if (!admins || admins.length === 0) return;

    const title = confirmed
      ? "Résolution confirmée par le client ✅"
      : "Problème toujours en cours ⚠️";
    const baseBody = confirmed
      ? `${userName || "Le client"} a confirmé que « ${subject} » est bien résolu.`
      : `${userName || "Le client"} indique que « ${subject} » n'est pas encore résolu.`;
    const body = note?.trim() ? `${baseBody} : ${note.trim().slice(0, 90)}` : baseBody;

    await Promise.all(
      admins.map((a) =>
        sendPushToUser(a.id, {
          title,
          body,
          url: "/admin/support",
          tag: `support-confirm-${Date.now()}`,
        })
      )
    );
  } catch (err) {
    console.warn("Échec notification push confirmation support:", err);
  }
}
