"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle, Clock, Lock } from "lucide-react";
import { getPaymentStatusAction, retryPaymentAction, type PaymentStatus } from "@/app/actions/paymentActions";
import { broadcastChange } from "@/lib/syncService";

/** Où mène l'achat une fois payé. */
function destination(s: PaymentStatus): { href: string; label: string } {
  if (s.purpose === "invitation") return { href: `/dashboard/events/${s.targetId}`, label: "Accéder à mon tableau de bord" };
  if (s.purpose === "carte") return { href: `/carte/${s.targetId}`, label: "Voir et partager ma carte" };
  return { href: "/prestataire/publicite", label: "Voir ma campagne" };
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 flex items-center justify-center px-5 py-28">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#eadfca] shadow-xl p-8 text-center">{children}</div>
    </main>
  );
}

/** Carte payée : lien à envoyer au destinataire. */
function ShareCard({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/carte/${id}` : `/carte/${id}`;
  return (
    <div className="mt-6 text-left">
      <p className="text-xs font-semibold text-gray-600 mb-1.5">Le lien de votre carte, à envoyer :</p>
      <div className="flex gap-2">
        <input readOnly value={url} className="flex-1 min-w-0 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs text-gray-700" />
        <button
          onClick={() => { navigator.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
          className="px-3 rounded-xl border border-gray-300 text-xs font-bold cursor-pointer"
        >
          {copied ? "Copié" : "Copier"}
        </button>
      </div>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`Je t'ai préparé une attention spéciale ✨ Découvre-la ici : ${url}`)}`}
        target="_blank"
        rel="noreferrer"
        className="mt-2 w-full inline-flex justify-center py-3 rounded-xl bg-[#25D366] text-white font-bold text-sm"
      >
        Envoyer sur WhatsApp
      </a>
    </div>
  );
}

const POLL_MS = 2500;
const MAX_WAIT_MS = 3 * 60_000;

function Retour() {
  const params = useSearchParams();
  const id = params.get("id") || "";
  const returnedOnError = params.get("echec") === "1";
  const [st, setSt] = useState<PaymentStatus | null | undefined>(undefined);
  const [timedOut, setTimedOut] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");
  const [round, setRound] = useState(0);
  const t0 = useRef(0);

  const poll = useCallback(async () => {
    const s = await getPaymentStatusAction(id).catch(() => null);
    setSt(s);
    return s;
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    t0.current = Date.now();
    const tick = async () => {
      const s = await poll();
      if (stop) return;
      if (s && s.status !== "pending") {
        if (s.status === "completed") {
          broadcastChange("events");
          broadcastChange("transactions");
        }
        return;
      }
      if (Date.now() - t0.current > MAX_WAIT_MS) { setTimedOut(true); return; }
      timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [id, poll, round]);

  const retry = async (mode?: "mobile_money" | "card") => {
    setRetrying(true);
    setRetryError("");
    const r = await retryPaymentAction(id, mode);
    if (r.ok) { window.location.href = r.checkoutUrl; return; }
    setRetrying(false);
    setRetryError(r.error);
  };

  if (!id || st === null) {
    return (
      <Card>
        <XCircle className="w-14 h-14 mx-auto text-gray-300" />
        <h1 className="font-serif text-2xl text-gray-900 mt-4">Paiement introuvable</h1>
        <p className="text-sm text-gray-500 mt-2">Ce lien de retour est incomplet. Si vous avez été débité, contactez-nous avec votre reçu.</p>
        <Link href="/" className="inline-block mt-6 text-sm font-semibold text-[#8a6a2f] underline">Retour à l&apos;accueil</Link>
      </Card>
    );
  }

  if (st === undefined || (st.status === "pending" && !timedOut)) {
    return (
      <Card>
        <Loader2 className="w-14 h-14 mx-auto text-[#b8924a] animate-spin" />
        <h1 className="font-serif text-2xl text-gray-900 mt-4">Confirmation du paiement…</h1>
        <p className="text-sm text-gray-500 mt-2">
          {returnedOnError
            ? "Nous vérifions l'état de votre paiement auprès de l'opérateur."
            : "Validez le paiement sur votre téléphone si on vous le demande. Cette page se met à jour toute seule."}
        </p>
        {st && <p className="text-xs text-gray-400 mt-4">{st.label} · {st.amount.toLocaleString("fr-FR")} FCFA</p>}
      </Card>
    );
  }

  if (st.status === "completed") {
    const d = destination(st);
    return (
      <Card>
        <CheckCircle2 className="w-16 h-16 mx-auto text-emerald-500" />
        <h1 className="font-serif text-3xl text-gray-900 mt-4">Paiement validé</h1>
        <p className="text-sm text-gray-500 mt-2">{st.label} · {st.amount.toLocaleString("fr-FR")} FCFA</p>
        {st.purpose === "carte" && <ShareCard id={st.targetId} />}
        <Link href={d.href} className="mt-7 w-full inline-flex justify-center py-4 rounded-2xl bg-black text-[#f0d999] font-bold text-sm">
          {d.label}
        </Link>
      </Card>
    );
  }

  // Échec, abandon, ou toujours en attente après 3 minutes
  const stillPending = st.status === "pending";
  return (
    <Card>
      {stillPending ? <Clock className="w-14 h-14 mx-auto text-amber-500" /> : <XCircle className="w-14 h-14 mx-auto text-red-500" />}
      <h1 className="font-serif text-2xl text-gray-900 mt-4">{stillPending ? "Paiement toujours en attente" : "Le paiement n'a pas abouti"}</h1>
      <p className="text-sm text-gray-500 mt-2">
        {stillPending
          ? "L'opérateur n'a pas encore confirmé votre paiement. Si vous avez validé, il sera pris en compte automatiquement : revenez sur cette page dans quelques minutes."
          : "Aucun montant n'a été prélevé. Vous pouvez réessayer avec Mobile Money ou par carte."}
      </p>
      {!stillPending && (
        <div className="grid grid-cols-2 gap-2 mt-6">
          <button disabled={retrying} onClick={() => retry("mobile_money")} className="py-3 rounded-xl border-2 border-[#1DA1F2] bg-[#E8F5FD] text-[#0d7fc4] text-sm font-bold disabled:opacity-60 cursor-pointer">
            Mobile Money
          </button>
          <button disabled={retrying} onClick={() => retry("card")} className="py-3 rounded-xl border-2 border-black bg-gray-50 text-black text-sm font-bold disabled:opacity-60 cursor-pointer">
            Carte bancaire
          </button>
        </div>
      )}
      {stillPending && (
        <button onClick={() => { setTimedOut(false); setRound((r) => r + 1); }} className="mt-6 text-sm font-semibold text-[#8a6a2f] underline cursor-pointer">
          Vérifier à nouveau
        </button>
      )}
      {retrying && <p className="text-xs text-gray-400 mt-3 flex items-center justify-center gap-1"><Loader2 size={12} className="animate-spin" /> Redirection vers le paiement…</p>}
      {retryError && <p className="mt-3 p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs">{retryError}</p>}
      <p className="text-[11px] text-gray-400 mt-6 flex items-center justify-center gap-1"><Lock size={11} /> Paiement sécurisé par Bictorys</p>
    </Card>
  );
}

export default function PaiementRetourPage() {
  return (
    <Suspense fallback={<main className="flex-1 flex items-center justify-center py-28"><Loader2 className="w-10 h-10 animate-spin text-[#b8924a]" /></main>}>
      <Retour />
    </Suspense>
  );
}
