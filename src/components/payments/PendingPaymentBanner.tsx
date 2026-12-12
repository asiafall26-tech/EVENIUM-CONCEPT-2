"use client";

import { useState } from "react";
import { Lock, Loader2 } from "lucide-react";
import { startCheckoutAction } from "@/app/actions/paymentActions";

/** Événement enregistré mais pas encore payé : l'invitation reste fermée aux invités jusqu'au paiement. */
export default function PendingPaymentBanner({ eventId }: { eventId: string }) {
  const [busy, setBusy] = useState<"" | "wave" | "orange_money">("");
  const [error, setError] = useState("");

  const pay = async (channel: "wave" | "orange_money") => {
    setBusy(channel);
    setError("");
    const r = await startCheckoutAction({ purpose: "invitation", targetId: eventId, mode: "mobile_money", channel });
    if (r.ok) { window.location.href = r.checkoutUrl; return; }
    setBusy("");
    setError(r.error);
  };

  return (
    <section className="rounded-3xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
      <p className="font-semibold text-amber-900 flex items-center gap-2"><Lock size={16} /> Paiement en attente</p>
      <p className="text-sm text-amber-800 mt-1">
        Votre invitation est prête mais pas encore activée : vos invités ne pourront l&apos;ouvrir qu&apos;après validation de votre transfert Wave ou Orange Money.
      </p>
      <div className="grid grid-cols-2 gap-2 mt-4 max-w-sm">
        <button disabled={!!busy} onClick={() => pay("wave")} className="py-3 rounded-xl bg-[#1DA1F2] hover:bg-[#148cd6] text-white text-sm font-bold disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2">
          {busy === "wave" && <Loader2 size={14} className="animate-spin" />} Payer par Wave
        </button>
        <button disabled={!!busy} onClick={() => pay("orange_money")} className="py-3 rounded-xl bg-[#FF6600] hover:bg-[#e05a00] text-white text-sm font-bold disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2">
          {busy === "orange_money" && <Loader2 size={14} className="animate-spin" />} Orange Money
        </button>
      </div>
      {error && <p className="mt-3 text-xs text-red-700">{error}</p>}
    </section>
  );
}
