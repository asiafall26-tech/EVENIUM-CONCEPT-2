"use client";

import { useState } from "react";
import { Check, Heart, Loader2, Send, X } from "lucide-react";
import { reactionPresetsFor, type PersonalKind, type PersonalTrackingState } from "@/lib/personalCardMode";

interface Props {
  kind: PersonalKind;
  variant?: "floating" | "inline";
  dark?: boolean;
  initialTracking?: PersonalTrackingState | null;
  onSubmit: (payload: { reaction?: string | null; replyNote?: string | null }) => Promise<{ ok: boolean; tracking?: PersonalTrackingState; error?: string }>;
}

/**
 * Interaction douce 1-à-1 pour les Vœux, Mots doux et Invitations Couple :
 * réaction en 1 clic + petit mot facultatif de retour (aucun formulaire RSVP lourd, aucun CTA commercial).
 */
export default function PersonalReactionBar({
  kind,
  variant = "inline",
  dark = false,
  initialTracking,
  onSubmit,
}: Props) {
  const presets = reactionPresetsFor(kind);
  const [open, setOpen] = useState(false);
  const [selectedReaction, setSelectedReaction] = useState<string>(initialTracking?.reaction || "");
  const [note, setNote] = useState<string>(initialTracking?.replyNote || "");
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState<boolean>(Boolean(initialTracking?.reaction || initialTracking?.replyNote));
  const [error, setError] = useState<string | null>(null);

  const handleQuickReaction = async (reaction: string) => {
    setSelectedReaction(reaction);
    setError(null);
    setSending(true);
    const res = await onSubmit({ reaction, replyNote: note.trim() || undefined });
    setSending(false);
    if (res.ok) {
      setSaved(true);
    } else {
      setError(res.error || "Impossible d'envoyer.");
    }
  };

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReaction && !note.trim()) return;
    setError(null);
    setSending(true);
    const res = await onSubmit({
      reaction: selectedReaction || presets[0],
      replyNote: note.trim() || undefined,
    });
    setSending(false);
    if (res.ok) {
      if (!selectedReaction) setSelectedReaction(presets[0]);
      setSaved(true);
      if (variant === "floating") {
        setTimeout(() => setOpen(false), 1200);
      }
    } else {
      setError(res.error || "Impossible d'envoyer.");
    }
  };

  const innerContent = (
    <div className="space-y-3 text-center">
      <p className={`text-[11px] uppercase tracking-[0.18em] font-bold ${dark ? "text-[#e8cf8a]" : "text-[#8f6f33]"}`}>
        {saved ? "Votre attention a bien été transmise ✨" : "Répondre en un geste"}
      </p>

      {/* 3 réactions 1 clic */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {presets.map((label) => {
          const active = selectedReaction === label;
          return (
            <button
              key={label}
              type="button"
              disabled={sending}
              onClick={() => handleQuickReaction(label)}
              style={
                active
                  ? { backgroundColor: "#1c140e", color: "#f0d999", borderColor: "#c9a45e" }
                  : undefined
              }
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
                active
                  ? "shadow-sm"
                  : dark
                    ? "bg-white/10 border-white/20 text-[#fbf7ee] hover:bg-white/20"
                    : "bg-[#faf7f2] border-[#e2d4bc] text-[#2b1f14] hover:border-[#b8924a]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Petit mot retour facultatif */}
      <form onSubmit={handleSubmitNote} className="flex items-center gap-2 pt-1 max-w-md mx-auto">
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          placeholder="Lui laisser un petit mot (facultatif)…"
          className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-full text-xs border outline-none ${
            dark
              ? "bg-white/10 border-white/20 text-white placeholder:text-white/50 focus:border-[#d4af37]"
              : "bg-white border-[#e2d4bc] text-gray-900 placeholder:text-gray-400 focus:border-[#b8924a]"
          }`}
        />
        <button
          type="submit"
          disabled={sending || (!note.trim() && !selectedReaction)}
          style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
          aria-label="Envoyer le petit mot"
          className="px-4 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40 cursor-pointer"
        >
          {sending ? <Loader2 size={13} className="animate-spin" /> : saved && !note.trim() ? <Check size={13} /> : <Send size={13} />}
          <span>Envoyer</span>
        </button>
      </form>

      {error && <p className="text-[11px] text-red-500 font-medium">{error}</p>}
    </div>
  );

  if (variant === "inline") {
    return (
      <div className={`pt-5 mt-5 border-t ${dark ? "border-[#d4af37]/30" : "border-[#d4af37]/30"}`}>
        {innerContent}
      </div>
    );
  }

  // Variant flottant discret pour les modèles plein écran (/invite/[id])
  return (
    <div
      className="fixed bottom-4 inset-x-0 z-50 px-3 flex justify-center pointer-events-none"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{ backgroundColor: "rgba(28, 20, 14, 0.92)", color: "#f0d999", borderColor: "rgba(201, 164, 94, 0.55)" }}
          className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-full border shadow-xl backdrop-blur-md text-xs font-bold transition-transform hover:scale-105 active:scale-95 cursor-pointer"
        >
          {saved ? <Check size={14} className="text-emerald-400" /> : <Heart size={14} className="fill-[#f0d999]" />}
          <span>{saved && selectedReaction ? selectedReaction : "Réagir / Laisser un mot"}</span>
        </button>
      ) : (
        <div
          className="pointer-events-auto w-full max-w-md rounded-3xl border border-[#c9a45e]/45 shadow-2xl p-4 sm:p-5 relative animate-in fade-in slide-in-from-bottom-4 duration-200"
          style={{ backgroundColor: "#fbf7f0" }}
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fermer"
            className="absolute top-3 right-3 p-1.5 rounded-full text-gray-400 hover:text-gray-800 hover:bg-gray-100 cursor-pointer"
          >
            <X size={15} />
          </button>
          {innerContent}
        </div>
      )}
    </div>
  );
}
