"use server";

import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { sendPushToUser } from "@/lib/notifications/serverPush";
import {
  detectPersonalKind,
  extractPersonalTracking,
  parseCardTrackingNote,
  personalKindLabel,
  serializeCardTrackingNote,
  type PersonalTrackingState,
} from "@/lib/personalCardMode";

const UUID_RE = /^[0-9a-f-]{36}$/i;

/* ============================================================================
 * 1. SUIVI POUR LES VŒUX / MOTS DOUX / COUPLE SERVIS VIA /invite/[id] (table `events`)
 * ============================================================================ */

export async function recordPersonalEventOpenedAction(
  eventId: string,
): Promise<{ ok: boolean; tracking?: PersonalTrackingState }> {
  if (!UUID_RE.test(eventId || "")) return { ok: false };
  try {
    const admin = getSupabaseAdmin();
    const { data: ev, error } = await admin
      .from("events")
      .select("id, client_id, name, type, plan, status, invitation_model_id, invitation_content")
      .eq("id", eventId)
      .maybeSingle();

    if (error || !ev || ev.status === "pending_payment") return { ok: false };
    const kind = detectPersonalKind(ev);
    if (!kind) return { ok: false };

    const content =
      ev.invitation_content && typeof ev.invitation_content === "object"
        ? { ...(ev.invitation_content as Record<string, unknown>) }
        : {};
    const prev = extractPersonalTracking(content);
    const now = new Date().toISOString();
    const isFirstOpen = !prev.openedAt;

    const next: PersonalTrackingState = {
      ...prev,
      openedAt: prev.openedAt || now,
      lastOpenedAt: now,
      openCount: (prev.openCount || 0) + 1,
    };

    content.personalTracking = next;
    await admin.from("events").update({ invitation_content: content }).eq("id", eventId);

    // Notification discrète à l'expéditeur uniquement à la 1re ouverture
    if (isFirstOpen && ev.client_id) {
      const label = personalKindLabel(kind);
      sendPushToUser(ev.client_id, {
        title: `✨ Votre ${label.toLowerCase()} vient d'être ouvert !`,
        body: `« ${ev.name || label} » a été découvert à l'instant.`,
        url: `/dashboard/events/${ev.id}`,
        tag: `personal-open-${ev.id}`,
      }).catch(() => {});
    }

    return { ok: true, tracking: next };
  } catch {
    return { ok: false };
  }
}

export async function submitPersonalEventReactionAction(
  eventId: string,
  payload: { reaction?: string | null; replyNote?: string | null },
): Promise<{ ok: boolean; tracking?: PersonalTrackingState; error?: string }> {
  if (!UUID_RE.test(eventId || "")) return { ok: false, error: "Lien invalide." };
  try {
    const admin = getSupabaseAdmin();
    const { data: ev, error } = await admin
      .from("events")
      .select("id, client_id, name, type, plan, status, invitation_model_id, invitation_content")
      .eq("id", eventId)
      .maybeSingle();

    if (error || !ev || ev.status === "pending_payment") {
      return { ok: false, error: "Création introuvable." };
    }

    const kind = detectPersonalKind(ev) || "voeu";
    const content =
      ev.invitation_content && typeof ev.invitation_content === "object"
        ? { ...(ev.invitation_content as Record<string, unknown>) }
        : {};
    const prev = extractPersonalTracking(content);
    const now = new Date().toISOString();

    const cleanReaction = typeof payload.reaction === "string" ? payload.reaction.trim().slice(0, 80) : "";
    const cleanNote = typeof payload.replyNote === "string" ? payload.replyNote.trim().slice(0, 500) : "";

    const next: PersonalTrackingState = {
      ...prev,
      openedAt: prev.openedAt || now,
      lastOpenedAt: now,
      openCount: Math.max(1, prev.openCount || 0),
      reaction: cleanReaction || prev.reaction,
      reactedAt: cleanReaction ? now : prev.reactedAt,
      replyNote: cleanNote || prev.replyNote,
      repliedAt: cleanNote ? now : prev.repliedAt,
    };

    content.personalTracking = next;
    const { error: updErr } = await admin
      .from("events")
      .update({ invitation_content: content })
      .eq("id", eventId);

    if (updErr) return { ok: false, error: "Impossible d'enregistrer votre réaction." };

    if (ev.client_id) {
      const label = personalKindLabel(kind);
      const bodyText = cleanNote
        ? `${cleanReaction ? `${cleanReaction} · ` : ""}« ${cleanNote.slice(0, 90)} »`
        : cleanReaction || `Nouvelle réaction sur « ${ev.name || label} »`;

      sendPushToUser(ev.client_id, {
        title: `❤️ Réaction sur votre ${label.toLowerCase()}`,
        body: bodyText,
        url: `/dashboard/events/${ev.id}`,
        tag: `personal-react-${ev.id}`,
      }).catch(() => {});
    }

    return { ok: true, tracking: next };
  } catch {
    return { ok: false, error: "Erreur réseau. Réessayez." };
  }
}

export async function getPersonalEventTrackingAction(eventId: string): Promise<PersonalTrackingState | null> {
  if (!UUID_RE.test(eventId || "")) return null;
  try {
    const admin = getSupabaseAdmin();
    const { data: ev } = await admin
      .from("events")
      .select("invitation_content")
      .eq("id", eventId)
      .maybeSingle();
    if (!ev) return null;
    return extractPersonalTracking(ev.invitation_content);
  } catch {
    return null;
  }
}

/** Enregistre le message d'accompagnement personnalisé d'une invitation / vœu / mot doux / couple. */
export async function saveEventAccompanimentMessageAction(
  eventId: string,
  message: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!UUID_RE.test(eventId || "")) return { ok: false, error: "Identifiant invalide." };
  try {
    const { createClient } = await import("@/utils/supabase/server");
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Connectez-vous pour enregistrer." };

    const admin = getSupabaseAdmin();
    const { data: ev } = await admin
      .from("events")
      .select("id, client_id, invitation_content")
      .eq("id", eventId)
      .maybeSingle();

    if (!ev || ev.client_id !== user.id) {
      return { ok: false, error: "Accès refusé." };
    }

    const clean = String(message || "").trim().slice(0, 1500);
    const content =
      ev.invitation_content && typeof ev.invitation_content === "object"
        ? { ...(ev.invitation_content as Record<string, unknown>), accompanimentMessage: clean }
        : { accompanimentMessage: clean };

    const { error } = await admin
      .from("events")
      .update({ invitation_message: clean, invitation_content: content })
      .eq("id", eventId);

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch {
    return { ok: false, error: "Erreur lors de la sauvegarde." };
  }
}

/* ============================================================================
 * 2. SUIVI POUR LES CARTES VIRTUELLES SERVIES VIA /carte/[id] (table `cartes_virtuelles`)
 * ============================================================================ */

export async function recordVirtualCardOpenedAction(
  cardId: string,
): Promise<{ ok: boolean; tracking?: PersonalTrackingState }> {
  if (!cardId || cardId.length > 60) return { ok: false };
  try {
    const admin = getSupabaseAdmin();
    const { data: card } = await admin
      .from("cartes_virtuelles")
      .select("id, user_id, type, title, recipient_name, payment_status, partner_response, partner_response_note")
      .eq("id", cardId)
      .maybeSingle();

    if (!card || card.payment_status === "pending") return { ok: false };

    const prev = parseCardTrackingNote(card.partner_response_note, card.partner_response);
    const now = new Date().toISOString();
    const isFirstOpen = !prev.openedAt;

    const next: PersonalTrackingState = {
      ...prev,
      openedAt: prev.openedAt || now,
      lastOpenedAt: now,
      openCount: (prev.openCount || 0) + 1,
    };

    await admin
      .from("cartes_virtuelles")
      .update({ partner_response_note: serializeCardTrackingNote(next) })
      .eq("id", cardId);

    if (isFirstOpen && card.user_id) {
      const kindLabel =
        card.type === "mot_doux" ? "mot doux" : card.type === "invitation_couple" ? "invitation couple" : "vœu";
      sendPushToUser(card.user_id, {
        title: `✨ ${card.recipient_name || "Votre destinataire"} vient d'ouvrir votre ${kindLabel} !`,
        body: `« ${card.title || "Votre carte"} » a été découvert à l'instant.`,
        url: "/dashboard",
        tag: `card-open-${card.id}`,
      }).catch(() => {});
    }

    return { ok: true, tracking: next };
  } catch {
    return { ok: false };
  }
}

export async function submitVirtualCardReactionAction(
  cardId: string,
  payload: { reaction?: string | null; replyNote?: string | null },
): Promise<{ ok: boolean; tracking?: PersonalTrackingState; error?: string }> {
  if (!cardId || cardId.length > 60) return { ok: false, error: "Carte invalide." };
  try {
    const admin = getSupabaseAdmin();
    const { data: card } = await admin
      .from("cartes_virtuelles")
      .select("id, user_id, type, title, recipient_name, payment_status, partner_response, partner_response_note")
      .eq("id", cardId)
      .maybeSingle();

    if (!card || card.payment_status === "pending") {
      return { ok: false, error: "Carte introuvable." };
    }

    const prev = parseCardTrackingNote(card.partner_response_note, card.partner_response);
    const now = new Date().toISOString();
    const cleanReaction = typeof payload.reaction === "string" ? payload.reaction.trim().slice(0, 80) : "";
    const cleanNote = typeof payload.replyNote === "string" ? payload.replyNote.trim().slice(0, 500) : "";

    const next: PersonalTrackingState = {
      ...prev,
      openedAt: prev.openedAt || now,
      lastOpenedAt: now,
      openCount: Math.max(1, prev.openCount || 0),
      reaction: cleanReaction || prev.reaction,
      reactedAt: cleanReaction ? now : prev.reactedAt,
      replyNote: cleanNote || prev.replyNote,
      repliedAt: cleanNote ? now : prev.repliedAt,
    };

    const { error: updErr } = await admin
      .from("cartes_virtuelles")
      .update({
        partner_response: "accepted",
        partner_response_note: serializeCardTrackingNote(next),
      })
      .eq("id", cardId);

    if (updErr) return { ok: false, error: "Enregistrement impossible." };

    if (card.user_id) {
      const bodyText = cleanNote
        ? `${cleanReaction ? `${cleanReaction} · ` : ""}« ${cleanNote.slice(0, 90)} »`
        : cleanReaction || `${card.recipient_name || "Votre destinataire"} a réagi ❤️`;

      sendPushToUser(card.user_id, {
        title: `❤️ ${card.recipient_name || "Réaction"} a répondu !`,
        body: bodyText,
        url: "/dashboard",
        tag: `card-react-${card.id}`,
      }).catch(() => {});
    }

    return { ok: true, tracking: next };
  } catch {
    return { ok: false, error: "Erreur réseau." };
  }
}
