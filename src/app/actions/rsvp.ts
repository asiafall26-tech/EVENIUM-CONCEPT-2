"use server";

import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { notifyRsvpReceived } from "@/lib/notifications/notifyTargetUser";
import { toE164 } from "@/lib/phone";

export interface GuestRsvpInput {
  eventId: string;
  guestId?: string | null;
  nom: string;
  email?: string | null;
  telephone?: string | null;
  statut_rsvp: "Confirmé" | "Refusé";
  nombre_accompagnants?: number;
  message?: string | null;
}

export async function submitGuestRsvpAction(input: GuestRsvpInput) {
  try {
    const admin = getSupabaseAdmin();
    if (!input.eventId || !input.nom?.trim()) {
      return { success: false, error: "Informations RSVP incomplètes." };
    }
    // Vérifier que l'événement existe et n'est pas verrouillé (non payé)
    const { data: evCheck } = await admin
      .from("events")
      .select("id, status, client_id, name")
      .eq("id", input.eventId)
      .maybeSingle();
    if (!evCheck) {
      return { success: false, error: "Événement introuvable." };
    }
    if (evCheck.status === "pending_payment") {
      return { success: false, error: "Cette invitation n'est pas encore activée." };
    }

    const row: Record<string, unknown> = {
      nom: input.nom.trim(),
      statut_rsvp: input.statut_rsvp,
      nombre_accompagnants: Math.max(0, Number(input.nombre_accompagnants) || 0),
    };

    if (input.email && input.email.trim()) row.email = input.email.trim();
    // Numéro au format international (+221…) : c'est lui qui rattache une réponse à un invité de la liste
    const phone = toE164(input.telephone);
    if (phone) row.telephone = phone;
    else if (input.telephone && input.telephone.trim()) row.telephone = input.telephone.trim();

    // Réponse depuis le lien général : on retrouve l'invité de la liste qui a ce numéro
    let targetId = input.guestId || null;
    if (!targetId && phone) {
      const { data: list } = await admin.from("guests").select("id, telephone").eq("event_id", input.eventId);
      const match = (list || []).find((g: { id: string; telephone: string | null }) => toE164(g.telephone) === phone);
      if (match) targetId = match.id;
    }

    // 1. Invité déjà dans la liste (lien personnel ou numéro reconnu)
    if (targetId) {
      input = { ...input, guestId: targetId };
      // Récupérer le message existant pour préserver le tag de groupe si présent
      let finalMessage = input.message && input.message.trim() ? input.message.trim() : null;
      try {
        const { data: existingGuest } = await admin
          .from("guests")
          .select("message")
          .eq("id", input.guestId)
          .eq("event_id", input.eventId)
          .maybeSingle();

        if (existingGuest?.message && existingGuest.message.startsWith("[Groupe:")) {
          const groupMatch = existingGuest.message.match(/^(\[Groupe:\s*[^\]]+\])/);
          if (groupMatch && finalMessage) {
            finalMessage = `${groupMatch[1]} ${finalMessage}`;
          } else if (groupMatch && !finalMessage) {
            finalMessage = groupMatch[1];
          }
        }
      } catch {
        // Ignorer
      }

      if (finalMessage) row.message = finalMessage;

      const { data: updated, error: updateErr } = await admin
        .from("guests")
        .update(row)
        .eq("id", input.guestId)
        .eq("event_id", input.eventId)
        .select()
        .single();

      if (!updateErr && updated) {
        // Notification organisateur
        try {
          const { data: ev } = await admin
            .from("events")
            .select("client_id, name")
            .eq("id", input.eventId)
            .maybeSingle();

          if (ev?.client_id) {
            await notifyRsvpReceived(ev.client_id, input.nom, ev.name || "Votre événement", input.eventId);
          }
        } catch {}

        return { success: true, guest: updated };
      }
    }

    // 2. Sinon, insertion standard pour le lien ouvert
    row.event_id = input.eventId;
    if (input.message && input.message.trim()) row.message = input.message.trim();

    let { data, error } = await admin.from("guests").insert([row]).select().single();

    // Fallback if message column somehow errors out
    if (error && row.message && error.message?.includes("message")) {
      delete row.message;
      const res = await admin.from("guests").insert([row]).select().single();
      data = res.data;
      error = res.error;
    }

    if (error) {
      console.error("submitGuestRsvpAction error:", error);
      return { success: false, error: error.message };
    }

    // Envoyer une notification push / in-app à l'organisateur
    try {
      const { data: ev } = await admin
        .from("events")
        .select("client_id, name")
        .eq("id", input.eventId)
        .maybeSingle();

      if (ev?.client_id) {
        await notifyRsvpReceived(ev.client_id, input.nom, ev.name || "Votre événement", input.eventId);
      }
    } catch (notifErr) {
      console.warn("Erreur envoi notification RSVP:", notifErr);
    }

    return { success: true, guest: data };
  } catch (err: any) {
    console.error("submitGuestRsvpAction exception:", err);
    return { success: false, error: err?.message || "Erreur serveur RSVP" };
  }
}
