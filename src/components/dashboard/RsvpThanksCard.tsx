"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, MessageCircleHeart } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { DEFAULT_THANKS } from "@/components/invitations/RsvpDialog";

/**
 * Messages affichés à l'invité juste après sa réponse (boîte de dialogue sur l'invitation).
 * Rangés dans events.invitation_content.thanks = { yes, no }.
 */
export default function RsvpThanksCard({ eventId }: { eventId: string }) {
  const [yes, setYes] = useState(DEFAULT_THANKS.yes);
  const [no, setNo] = useState(DEFAULT_THANKS.no);
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    const supabase = createClient();
    supabase.from("events").select("invitation_content").eq("id", eventId).maybeSingle().then(({ data }) => {
      const t = (data?.invitation_content as any)?.thanks;
      if (t?.yes) setYes(t.yes);
      if (t?.no) setNo(t.no);
      setLoaded(true);
    });
  }, [eventId]);

  const save = async () => {
    setState("saving");
    const supabase = createClient();
    const { data } = await supabase.from("events").select("invitation_content").eq("id", eventId).maybeSingle();
    const content = { ...((data?.invitation_content as Record<string, unknown>) || {}), thanks: { yes: yes.trim() || DEFAULT_THANKS.yes, no: no.trim() || DEFAULT_THANKS.no } };
    const { error } = await supabase.from("events").update({ invitation_content: content }).eq("id", eventId);
    setState(error ? "error" : "saved");
    if (!error) setTimeout(() => setState("idle"), 2200);
  };

  return (
    <section className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <MessageCircleHeart size={18} className="text-[#b8924a]" />
        <h2 className="font-serif text-xl sm:text-2xl text-gray-900">Messages de remerciement</h2>
      </div>
      <p className="text-xs text-gray-500 -mt-2">Affichés à l&apos;invité dès qu&apos;il répond. <code className="text-[#8f6f33]">{"{prénom}"}</code> est remplacé par son prénom.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5">
          <span className="text-xs font-bold text-emerald-700">S&apos;il vient ✓</span>
          <textarea value={yes} onChange={(e) => setYes(e.target.value)} disabled={!loaded} rows={3} className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#b8924a] outline-none" />
        </label>
        <label className="grid gap-1.5">
          <span className="text-xs font-bold text-rose-700">S&apos;il ne vient pas ✕</span>
          <textarea value={no} onChange={(e) => setNo(e.target.value)} disabled={!loaded} rows={3} className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#b8924a] outline-none" />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={!loaded || state === "saving"} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black text-[#f0d999] text-sm font-bold disabled:opacity-50">
          {state === "saving" ? <Loader2 size={15} className="animate-spin" /> : state === "saved" ? <Check size={15} /> : null}
          {state === "saved" ? "Enregistré" : "Enregistrer"}
        </button>
        {state === "error" && <span className="text-sm text-red-600">Enregistrement impossible, réessayez.</span>}
      </div>
    </section>
  );
}
