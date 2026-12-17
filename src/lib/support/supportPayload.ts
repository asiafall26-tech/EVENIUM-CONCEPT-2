export interface SupportAttachment {
  name: string;
  url: string;
  size?: number;
  type?: "image" | "video" | "audio" | "file";
}

export type SupportTicketStatus = "en attente" | "en cours de résolution" | "résolu";
export type SupportClientConfirmation = "confirmed" | "rejected" | null;

export interface SupportPayloadMeta {
  attachments?: SupportAttachment[];
  audioUrl?: string | null;
  audioDuration?: number;
  adminNote?: string | null;
  clientConfirmation?: SupportClientConfirmation;
  clientConfirmationNote?: string | null;
  clientConfirmedAt?: string | null;
  updatedAt?: string | null;
}

export function normalizeSupportStatus(raw?: string | null): SupportTicketStatus {
  const s = (raw || "").toLowerCase().trim();
  if (s === "résolu" || s === "resolu" || s === "fermé" || s === "ferme" || s === "resolved") {
    return "résolu";
  }
  if (
    s.includes("cours") ||
    s.includes("traitement") ||
    s === "in_progress" ||
    s === "progress"
  ) {
    return "en cours de résolution";
  }
  return "en attente";
}

export function encodeSupportMessage(
  message: string,
  attachments?: SupportAttachment[],
  audioUrl?: string,
  audioDuration?: number,
  extra?: Partial<SupportPayloadMeta>
): string {
  const hasMeta =
    (attachments && attachments.length > 0) ||
    Boolean(audioUrl) ||
    Boolean(extra?.adminNote) ||
    Boolean(extra?.clientConfirmation) ||
    Boolean(extra?.clientConfirmationNote) ||
    Boolean(extra?.clientConfirmedAt) ||
    Boolean(extra?.updatedAt);

  if (!hasMeta) {
    return message.trim();
  }

  const payload: SupportPayloadMeta = {
    attachments: attachments || [],
    audioUrl: audioUrl || null,
    audioDuration: audioDuration || 0,
    ...(extra?.adminNote !== undefined ? { adminNote: extra.adminNote } : {}),
    ...(extra?.clientConfirmation !== undefined ? { clientConfirmation: extra.clientConfirmation } : {}),
    ...(extra?.clientConfirmationNote !== undefined ? { clientConfirmationNote: extra.clientConfirmationNote } : {}),
    ...(extra?.clientConfirmedAt !== undefined ? { clientConfirmedAt: extra.clientConfirmedAt } : {}),
    ...(extra?.updatedAt !== undefined ? { updatedAt: extra.updatedAt } : {}),
  };

  return `${message.trim()}\n\n[EVENIUM_SUPPORT_PAYLOAD]${JSON.stringify(payload)}[/EVENIUM_SUPPORT_PAYLOAD]`;
}

export function decodeSupportTicket(ticket: any) {
  if (!ticket) return ticket;
  let text = String(ticket.message || "");
  let attachments: SupportAttachment[] = Array.isArray(ticket.attachments) ? ticket.attachments : [];
  let audioUrl: string | null = ticket.audio_url || null;
  let audioDuration: number = Number(ticket.audio_duration) || 0;
  let adminNote: string | null = null;
  let clientConfirmation: SupportClientConfirmation = null;
  let clientConfirmationNote: string | null = null;
  let clientConfirmedAt: string | null = null;
  let updatedAt: string | null = ticket.updated_at || null;

  if (text.includes("[EVENIUM_SUPPORT_PAYLOAD]")) {
    try {
      const match = text.match(/\[EVENIUM_SUPPORT_PAYLOAD\]([\s\S]*?)\[\/EVENIUM_SUPPORT_PAYLOAD\]/);
      if (match && match[1]) {
        const parsed = JSON.parse(match[1]) as SupportPayloadMeta;
        if (parsed.attachments && (!attachments || attachments.length === 0)) {
          attachments = parsed.attachments;
        }
        if (parsed.audioUrl && !audioUrl) {
          audioUrl = parsed.audioUrl;
        }
        if (parsed.audioDuration && !audioDuration) {
          audioDuration = parsed.audioDuration;
        }
        if (typeof parsed.adminNote === "string") adminNote = parsed.adminNote;
        if (parsed.clientConfirmation === "confirmed" || parsed.clientConfirmation === "rejected") {
          clientConfirmation = parsed.clientConfirmation;
        }
        if (typeof parsed.clientConfirmationNote === "string") clientConfirmationNote = parsed.clientConfirmationNote;
        if (typeof parsed.clientConfirmedAt === "string") clientConfirmedAt = parsed.clientConfirmedAt;
        if (typeof parsed.updatedAt === "string") updatedAt = parsed.updatedAt;
        text = text.replace(/\[EVENIUM_SUPPORT_PAYLOAD\][\s\S]*?\[\/EVENIUM_SUPPORT_PAYLOAD\]/, "").trim();
      } else {
        // Repli si le bloc est tronqué : ne jamais exposer le JSON brut
        text = text.replace(/\[EVENIUM_SUPPORT_PAYLOAD\][\s\S]*$/, "").trim();
      }
    } catch {
      text = text.replace(/\[EVENIUM_SUPPORT_PAYLOAD\][\s\S]*?(?:\[\/EVENIUM_SUPPORT_PAYLOAD\]|$)/, "").trim();
    }
  }

  return {
    ...ticket,
    status: normalizeSupportStatus(ticket.status),
    cleanMessage: text,
    attachments,
    audioUrl,
    audioDuration,
    adminNote,
    clientConfirmation,
    clientConfirmationNote,
    clientConfirmedAt,
    updatedAt,
  };
}
