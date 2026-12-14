"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, Lock, Loader2 } from "lucide-react";
import {
  getAvailablePaymentModesAction,
  getEventPendingPaymentAction,
  startCheckoutAction,
} from "@/app/actions/paymentActions";

/** Événement enregistré mais pas encore payé : affiche le suivi de validation si déjà signalé, sinon Wave / OM. */
export default function PendingPaymentBanner({ eventId }: { eventId: string }) {
  const [busy, setBusy] = useState<"" | "wave" | "orange_money">("");
  const [error, setError] = useState("");
  const [existing, setExisting] = useState<{
    paymentId: string;
    referenceCode: string;
    method: string;
    amount: number;
    submittedAt: string | null;
  } | null>(null);
  const [modes, setModes] = useState({ hasWave: true, hasOm: true });

  useEffect(() => {
    let active = true;
    Promise.all([
      getEventPendingPaymentAction(eventId).catch(() => null),
      getAvailablePaymentModesAction().catch(() => null),
    ]).then(([pay, m]) => {
      if (!active) return;
      if (pay) setExisting(pay);
      if (m && (m.hasWave || m.hasOm)) setModes({ hasWave: m.hasWave, hasOm: m.hasOm });
    });
    return () => {
      active = false;
    };
  }, [eventId]);

  const pay = async (channel: "wave" | "orange_money") => {
    setBusy(channel);
    setError("");
    const r = await startCheckoutAction({ purpose: "invitation", targetId: eventId, mode: "mobile_money", channel });
    if (r.ok) {
      window.location.href = r.checkoutUrl;
      return;
    }
    setBusy("");
    setError(r.error);
  };

  // Paiement déjà signalé par le client : ne PAS redemander de payer !
  if (existing?.submittedAt) {
    return (
      <section className="rounded-3xl border border-amber-300 bg-amber-50 p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-amber-950 flex items-center gap-2 text-sm sm:text-base">
            <Clock size={17} className="text-amber-600" /> Vérification de votre paiement en cours
          </p>
          <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
            Réf. {existing.referenceCode}
          </span>
        </div>
        <p className="text-sm text-amber-900/90 leading-relaxed">
          Nous avons bien reçu la confirmation de votre transfert de{" "}
          <strong>{existing.amount.toLocaleString("fr-FR")} FCFA</strong>. Votre invitation et son lien de partage seront débloqués automatiquement dès validation par notre équipe.
        </p>
        <Link
          href={`/paiement/direct?id=${existing.paymentId}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-[#f0d999] text-xs font-bold transition-colors"
        >
          Suivre l&apos;état de validation <ArrowRight size={14} />
        </Link>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
      <p className="font-semibold text-amber-900 flex items-center gap-2">
        <Lock size={16} /> Paiement en attente
      </p>
      <p className="text-sm text-amber-800 mt-1">
        Votre invitation est prête mais pas encore activée : vos invités ne pourront l&apos;ouvrir qu&apos;après validation de votre transfert Wave ou Orange Money.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4 max-w-sm">
        {modes.hasWave && (
          <button
            type="button"
            disabled={!!busy}
            onClick={() => pay("wave")}
            className="py-3 rounded-xl bg-[#1DA1F2] hover:bg-[#148cd6] text-white text-sm font-bold disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {busy === "wave" && <Loader2 size={14} className="animate-spin" />} Payer par Wave
          </button>
        )}
        {modes.hasOm && (
          <button
            type="button"
            disabled={!!busy}
            onClick={() => pay("orange_money")}
            className="py-3 rounded-xl bg-[#FF6600] hover:bg-[#e05a00] text-white text-sm font-bold disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {busy === "orange_money" && <Loader2 size={14} className="animate-spin" />} Orange Money
          </button>
        )}
      </div>
      {error && <p className="mt-3 text-xs text-red-700 font-medium">{error}</p>}
    </section>
  );
}
