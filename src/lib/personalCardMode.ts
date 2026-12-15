export type PersonalKind = "voeu" | "mot_doux" | "couple";

export interface PersonalTrackingState {
  openedAt: string | null;
  lastOpenedAt: string | null;
  openCount: number;
  reaction: string | null;
  reactedAt: string | null;
  replyNote: string | null;
  repliedAt: string | null;
}

export const EMPTY_PERSONAL_TRACKING: PersonalTrackingState = {
  openedAt: null,
  lastOpenedAt: null,
  openCount: 0,
  reaction: null,
  reactedAt: null,
  replyNote: null,
  repliedAt: null,
};

function norm(v?: string | null): string {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Détermine si un événement / création Evenium est une attention personnelle 1-à-1
 * (Vœu, Mot doux ou Invitation Couple) qui doit bénéficier du mode léger sans RSVP / Budget / Agenda.
 */
export function detectPersonalKind(input?: {
  type?: string | null;
  plan?: string | null;
  invitation_model_id?: string | null;
  invitationModelId?: string | null;
}): PersonalKind | null {
  if (!input) return null;
  const hay = [input.type, input.plan, input.invitation_model_id, input.invitationModelId]
    .map(norm)
    .join(" ");

  if (hay.includes("mot doux") || hay.includes("mots doux") || hay.includes("mot_doux") || hay.includes("mot-doux")) {
    return "mot_doux";
  }
  if (hay.includes("couple")) {
    return "couple";
  }
  if (hay.includes("voeu") || hay.includes("voeux")) {
    return "voeu";
  }
  return null;
}

export function personalKindLabel(kind: PersonalKind): string {
  if (kind === "mot_doux") return "Mot doux";
  if (kind === "couple") return "Invitation Couple";
  return "Vœu";
}

export function reactionPresetsFor(kind: PersonalKind): string[] {
  if (kind === "mot_doux") {
    return ["❤️ Reçu avec amour", "🥰 Tu m'as fait sourire", "✨ Je pense à toi"];
  }
  if (kind === "couple") {
    return ["❤️ Oui, j'accepte", "🥰 J'ai trop hâte !", "✨ On se voit là-bas"];
  }
  return ["❤️ Merci beaucoup", "🥹 Trop touché(e)", "✨ Magnifique"];
}

export function extractPersonalTracking(invitationContent: unknown): PersonalTrackingState {
  if (!invitationContent || typeof invitationContent !== "object") {
    return { ...EMPTY_PERSONAL_TRACKING };
  }
  const raw = (invitationContent as Record<string, unknown>).personalTracking;
  if (!raw || typeof raw !== "object") {
    return { ...EMPTY_PERSONAL_TRACKING };
  }
  const t = raw as Record<string, unknown>;
  return {
    openedAt: typeof t.openedAt === "string" ? t.openedAt : null,
    lastOpenedAt: typeof t.lastOpenedAt === "string" ? t.lastOpenedAt : null,
    openCount: Number(t.openCount) || 0,
    reaction: typeof t.reaction === "string" && t.reaction.trim() ? t.reaction.trim() : null,
    reactedAt: typeof t.reactedAt === "string" ? t.reactedAt : null,
    replyNote: typeof t.replyNote === "string" && t.replyNote.trim() ? t.replyNote.trim() : null,
    repliedAt: typeof t.repliedAt === "string" ? t.repliedAt : null,
  };
}

/** Encode / décode le suivi sur `cartes_virtuelles.partner_response_note` (sans migration SQL). */
export function parseCardTrackingNote(note?: string | null, partnerResponse?: string | null): PersonalTrackingState {
  if (note && note.startsWith("__EV_TRK__:")) {
    try {
      const parsed = JSON.parse(note.slice("__EV_TRK__:".length)) as Partial<PersonalTrackingState>;
      return {
        openedAt: typeof parsed.openedAt === "string" ? parsed.openedAt : null,
        lastOpenedAt: typeof parsed.lastOpenedAt === "string" ? parsed.lastOpenedAt : null,
        openCount: Number(parsed.openCount) || 0,
        reaction:
          typeof parsed.reaction === "string" && parsed.reaction.trim()
            ? parsed.reaction.trim()
            : partnerResponse === "accepted"
              ? "❤️ Oui, j'accepte"
              : null,
        reactedAt: typeof parsed.reactedAt === "string" ? parsed.reactedAt : null,
        replyNote: typeof parsed.replyNote === "string" && parsed.replyNote.trim() ? parsed.replyNote.trim() : null,
        repliedAt: typeof parsed.repliedAt === "string" ? parsed.repliedAt : null,
      };
    } catch {
      /* fallback */
    }
  }
  return {
    ...EMPTY_PERSONAL_TRACKING,
    reaction: partnerResponse === "accepted" ? "❤️ Oui, j'accepte" : null,
    replyNote: note && !note.startsWith("__EV_TRK__:") ? note : null,
  };
}

export function serializeCardTrackingNote(state: PersonalTrackingState): string {
  return `__EV_TRK__:${JSON.stringify(state)}`;
}
