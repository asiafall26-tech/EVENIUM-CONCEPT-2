"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";
import {
  getDirectPaymentCheckoutAction,
  retryPaymentAction,
  submitDirectPaymentProofAction,
  type DirectChannel,
  type DirectCheckoutData,
} from "@/app/actions/paymentActions";
import { broadcastChange } from "@/lib/syncService";

function destination(d: DirectCheckoutData): { href: string; label: string } {
  if (d.purpose === "invitation") return { href: `/dashboard/events/${d.targetId}`, label: "Accéder à mon tableau de bord" };
  if (d.purpose === "carte") return { href: `/carte/${d.targetId}`, label: "Voir et partager ma carte" };
  return { href: "/prestataire/publicite", label: "Voir ma campagne" };
}

function waDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 9 && /^(70|75|76|77|78)/.test(digits)) return `221${digits}`;
  return digits;
}

function DirectCheckoutContent() {
  const params = useSearchParams();
  const id = params.get("id") || "";

  const [data, setData] = useState<DirectCheckoutData | null | undefined>(undefined);
  const [channel, setChannel] = useState<DirectChannel>("wave");
  const [senderPhone, setSenderPhone] = useState("");
  const [txRef, setTxRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [copiedKey, setCopiedKey] = useState<"" | "phone" | "amount" | "ref" | "cardUrl">("");
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    if (!id) {
      setData(null);
      return null;
    }
    const res = await getDirectPaymentCheckoutAction(id).catch(() => null);
    setData(res);
    return res;
  }, [id]);

  // Chargement initial
  useEffect(() => {
    let active = true;
    load().then((res) => {
      if (!active || !res) return;
      const hasWave = Boolean(res.merchant.waveNumber || res.merchant.waveLink);
      const hasOm = Boolean(res.merchant.omNumber);
      if (res.method === "orange_money" && hasOm) setChannel("orange_money");
      else if (hasWave) setChannel("wave");
      else if (hasOm) setChannel("orange_money");
      if (res.senderPhone) setSenderPhone(res.senderPhone);
      if (res.txRef) setTxRef(res.txRef);
    });
    return () => {
      active = false;
    };
  }, [load]);

  // Rafraîchissement automatique UNIQUEMENT après que le client a signalé son transfert (et en pause si onglet masqué)
  const shouldPoll = Boolean(id && data?.status === "pending" && data?.submittedAt);
  useEffect(() => {
    if (!shouldPoll) return;
    const timer = setInterval(async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const next = await getDirectPaymentCheckoutAction(id).catch(() => null);
      if (!next) return;
      setData(next);
      if (next.status === "completed") {
        broadcastChange("events");
        broadcastChange("transactions");
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [id, shouldPoll]);

  const copyText = (text: string, key: "phone" | "amount" | "ref" | "cardUrl") => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 2000);
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSubmitError("");
    setSubmitting(true);
    const res = await submitDirectPaymentProofAction({
      id: data.id,
      channel,
      senderPhone,
      txRef,
    });
    setSubmitting(false);
    if (!res.ok) {
      setSubmitError(res.error);
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            method: channel,
            submittedAt: res.submittedAt,
            senderPhone,
            txRef,
          }
        : prev,
    );
  };

  const handleRetry = async () => {
    if (!data) return;
    setRetrying(true);
    const r = await retryPaymentAction(data.id, "mobile_money", channel);
    if (r.ok) {
      window.location.href = r.checkoutUrl;
      return;
    }
    setRetrying(false);
    setSubmitError(r.error);
  };

  if (data === undefined) {
    return (
      <main className="flex-1 flex items-center justify-center px-4 py-28 bg-[#faf7f2]">
        <div className="text-center space-y-3">
          <Loader2 className="w-10 h-10 mx-auto text-[#b8924a] animate-spin" />
          <p className="text-sm text-gray-500">Préparation de votre paiement…</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="flex-1 flex items-center justify-center px-5 py-28 bg-[#faf7f2]">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#eadfca] shadow-xl p-8 text-center">
          <XCircle className="w-14 h-14 mx-auto text-gray-300" />
          <h1 className="font-serif text-2xl text-gray-900 mt-4">Paiement introuvable</h1>
          <p className="text-sm text-gray-500 mt-2">Ce lien de paiement est invalide ou a expiré.</p>
          <Link href="/" className="inline-block mt-6 text-sm font-semibold text-[#8a6a2f] underline">
            Retour à l&apos;accueil
          </Link>
        </div>
      </main>
    );
  }

  // 1. PAIEMENT VALIDÉ PAR L'ADMIN
  if (data.status === "completed") {
    const dest = destination(data);
    const cardUrl = typeof window !== "undefined" ? `${window.location.origin}/carte/${data.targetId}` : `/carte/${data.targetId}`;
    return (
      <main className="flex-1 flex items-center justify-center px-4 py-24 bg-[#faf7f2]">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#eadfca] shadow-xl p-7 sm:p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9 text-emerald-600" />
          </div>
          <h1 className="font-serif text-3xl text-gray-900 mt-4">Paiement validé !</h1>
          <p className="text-sm text-gray-600 mt-2">
            {data.label} · <strong>{data.amount.toLocaleString("fr-FR")} FCFA</strong>
          </p>
          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-xl px-3 py-2 mt-4">
            Votre accès est maintenant actif. Vous pouvez partager votre invitation immédiatement.
          </p>

          {data.purpose === "carte" && (
            <div className="mt-5 text-left">
              <p className="text-xs font-semibold text-gray-600 mb-1.5">Lien de votre carte :</p>
              <div className="flex gap-2">
                <input readOnly value={cardUrl} className="flex-1 min-w-0 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-700" />
                <button
                  type="button"
                  onClick={() => copyText(cardUrl, "cardUrl")}
                  className="px-3 rounded-xl border border-gray-300 text-xs font-bold cursor-pointer"
                >
                  {copiedKey === "cardUrl" ? "Copié" : "Copier"}
                </button>
              </div>
            </div>
          )}

          <Link
            href={dest.href}
            className="mt-6 w-full inline-flex items-center justify-center py-4 rounded-2xl bg-black hover:bg-neutral-800 text-[#f0d999] font-bold text-sm transition-colors"
          >
            {dest.label}
          </Link>
        </div>
      </main>
    );
  }

  // 2. PAIEMENT REFUSÉ / ANNULÉ
  if (data.status === "failed") {
    return (
      <main className="flex-1 flex items-center justify-center px-4 py-24 bg-[#faf7f2]">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#eadfca] shadow-xl p-7 sm:p-8 text-center">
          <XCircle className="w-14 h-14 mx-auto text-red-500" />
          <h1 className="font-serif text-2xl text-gray-900 mt-4">Paiement non validé</h1>
          <p className="text-sm text-gray-600 mt-2">
            {data.failureReason || "Nous n'avons pas pu confirmer la réception du transfert."}
          </p>
          <button
            type="button"
            disabled={retrying}
            onClick={handleRetry}
            className="mt-6 w-full py-3.5 rounded-2xl bg-black text-[#f0d999] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {retrying && <Loader2 size={15} className="animate-spin" />}
            Réessayer le paiement
          </button>
          {submitError && (
            <p className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {submitError}
            </p>
          )}
        </div>
      </main>
    );
  }

  const hasWave = Boolean(data.merchant.waveNumber || data.merchant.waveLink);
  const hasOm = Boolean(data.merchant.omNumber);
  const activeNumber = channel === "wave" ? data.merchant.waveNumber : data.merchant.omNumber;
  const waTarget = waDigits(data.merchant.whatsappNumber || data.merchant.waveNumber || data.merchant.omNumber);
  const channelLabel = channel === "wave" ? "Wave" : "Orange Money";
  const waMessage = [
    `Bonjour ${data.merchant.holderName || "Evenium"} 👋`,
    `J'ai une question concernant mon paiement ${channelLabel} :`,
    `• Référence : ${data.referenceCode}`,
    `• Commande : ${data.label}`,
    `• Montant : ${data.amount.toLocaleString("fr-FR")} FCFA`,
    senderPhone ? `• Mon numéro : ${senderPhone}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const waHref = waTarget ? `https://wa.me/${waTarget}?text=${encodeURIComponent(waMessage)}` : "";
  const waitMinutes = data.merchant.waitMinutes || 5;

  // 3. PAIEMENT SIGNALÉ PAR LE CLIENT — ATTENTE RASSURANTE (ZÉRO CAPTURE DEMANDÉE)
  if (data.submittedAt) {
    return (
      <main className="flex-1 flex items-center justify-center px-4 py-24 bg-[#faf7f2]">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#eadfca] shadow-xl p-7 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
            <Clock className="w-8 h-8 text-amber-600" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 uppercase tracking-wider">
              <Loader2 size={11} className="animate-spin" /> Vérification en cours
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl text-gray-900 mt-3">Merci ! Votre paiement est bien enregistré</h1>
            <p className="text-sm text-gray-700 mt-2.5 leading-relaxed">
              Merci de patienter environ <strong>{waitMinutes} minute{waitMinutes > 1 ? "s" : ""}</strong> le temps que notre équipe vérifie la réception de votre transfert{" "}
              <strong>{channelLabel}</strong> de <strong>{data.amount.toLocaleString("fr-FR")} FCFA</strong>.
            </p>
            <p className="text-xs text-gray-500 mt-2.5 leading-relaxed bg-[#faf7f2] border border-[#eadfca]/80 rounded-2xl p-3.5">
              <strong>Aucune capture d&apos;écran n&apos;est nécessaire.</strong> Vous pouvez rester sur cette page — elle débloquera votre invitation toute seule dès validation — ou accéder dès maintenant à votre tableau de bord.
            </p>
          </div>

          <div className="rounded-2xl bg-gray-50 border border-gray-200/80 p-4 text-left space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-gray-500">Référence</span>
              <span className="font-mono font-bold text-gray-900">{data.referenceCode}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-gray-500">Commande</span>
              <span className="font-semibold text-gray-900 text-right">{data.label}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-gray-500">Numéro utilisé</span>
              <span className="font-mono font-semibold text-gray-900">{data.senderPhone}</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <Link
              href={
                data.purpose === "invitation"
                  ? `/dashboard/events/${data.targetId}`
                  : data.purpose === "campagne"
                    ? "/prestataire/publicite"
                    : "/cartes/retrouver"
              }
              className="w-full inline-flex items-center justify-center py-3.5 px-4 rounded-2xl bg-black hover:bg-neutral-800 text-[#f0d999] font-bold text-sm transition-colors"
            >
              {data.purpose === "carte" ? "Retrouver ma carte" : data.purpose === "campagne" ? "Aller sur mes campagnes" : "Aller sur mon tableau de bord"}
            </Link>

            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                onClick={() => load()}
                className="font-semibold text-[#8a6a2f] hover:underline cursor-pointer"
              >
                Actualiser le statut
              </button>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                >
                  <MessageCircle size={13} /> Besoin d&apos;aide sur WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      </main>
    );
  }

  // 4. ÉCRAN PRINCIPAL DE TRANSFERT DIRECT WAVE / ORANGE MONEY
  return (
    <main className="flex-1 flex items-center justify-center px-4 py-20 sm:py-24 bg-[#faf7f2]">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-[#eadfca] shadow-xl overflow-hidden">
        {/* En-tête montant & référence */}
        <div className="bg-[#18120d] text-white px-6 py-6 sm:px-7">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-[0.18em] text-[#d9c08c] font-semibold">
              Paiement Direct Evenium
            </span>
            <button
              type="button"
              onClick={() => copyText(data.referenceCode, "ref")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-mono font-bold text-[#f3e5ab] cursor-pointer"
              title="Copier la référence"
            >
              {copiedKey === "ref" ? <Check size={12} /> : <Copy size={12} />}
              {data.referenceCode}
            </button>
          </div>

          <p className="text-xs text-white/70 mt-2 truncate">{data.label}</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-serif text-3xl sm:text-4xl font-bold text-[#f3e5ab]">
              {data.amount.toLocaleString("fr-FR")} <span className="text-lg font-sans font-semibold text-white/80">FCFA</span>
            </p>
            <button
              type="button"
              onClick={() => copyText(String(data.amount), "amount")}
              className="text-xs text-white/80 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedKey === "amount" ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              {copiedKey === "amount" ? "Copié" : "Copier"}
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-6">
          {/* Choix Wave / Orange Money */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2.5">
              1. Choisissez votre moyen de paiement
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {hasWave && (
                <button
                  type="button"
                  onClick={() => setChannel("wave")}
                  className={`py-3.5 px-3 rounded-2xl border-2 text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    channel === "wave"
                      ? "border-[#1DA1F2] bg-[#E8F5FD] text-[#0b6ea9] shadow-sm"
                      : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                  }`}
                >
                  <Smartphone size={16} /> Wave
                </button>
              )}
              {hasOm && (
                <button
                  type="button"
                  onClick={() => setChannel("orange_money")}
                  className={`py-3.5 px-3 rounded-2xl border-2 text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    channel === "orange_money"
                      ? "border-[#FF6600] bg-[#FFF2E8] text-[#c74f00] shadow-sm"
                      : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                  }`}
                >
                  <Smartphone size={16} /> Orange Money
                </button>
              )}
            </div>
          </div>

          {/* Numéro à créditer */}
          <div
            className={`rounded-2xl border-2 p-4 sm:p-5 space-y-3 ${
              channel === "wave" ? "border-[#1DA1F2]/30 bg-[#f5fbff]" : "border-[#FF6600]/30 bg-[#fff9f5]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-gray-700">
                2. Envoyez <strong>{data.amount.toLocaleString("fr-FR")} FCFA</strong> par {channelLabel} au :
              </p>
              <span className="text-[11px] font-semibold text-gray-500">{data.merchant.holderName}</span>
            </div>

            {activeNumber && (
              <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-gray-200 px-4 py-3">
                <span className="font-mono text-lg sm:text-xl font-extrabold text-gray-950 tracking-wide">
                  {activeNumber}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(activeNumber.replace(/\s+/g, ""), "phone")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                    copiedKey === "phone"
                      ? "bg-emerald-600 text-white"
                      : channel === "wave"
                        ? "bg-[#1DA1F2] hover:bg-[#148cd6] text-white"
                        : "bg-[#FF6600] hover:bg-[#e05a00] text-white"
                  }`}
                >
                  {copiedKey === "phone" ? <Check size={14} /> : <Copy size={14} />}
                  {copiedKey === "phone" ? "Copié !" : "Copier"}
                </button>
              </div>
            )}

            {channel === "wave" && data.merchant.waveLink && (
              <a
                href={data.merchant.waveLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#1DA1F2] hover:bg-[#148cd6] text-white font-bold text-xs sm:text-sm transition-colors"
              >
                <ExternalLink size={15} />
                Ouvrir l&apos;application Wave directement
              </a>
            )}

            {data.merchant.instructions && (
              <p className="text-xs text-gray-600 leading-relaxed">{data.merchant.instructions}</p>
            )}

            <p className="text-[11px] text-gray-500 flex items-start gap-1.5 pt-1">
              <Globe size={13} className="shrink-0 mt-0.5 text-[#8a6a2f]" />
              <span>
                <strong>Depuis l&apos;étranger (carte bancaire)</strong> : vous pouvez transférer directement vers ce numéro via{" "}
                <strong>Sendwave</strong>, <strong>TapTap Send</strong> ou <strong>Wave</strong>.
              </span>
            </p>
          </div>

          {/* Formulaire de confirmation (zéro capture demandée) */}
          <form onSubmit={handleSubmitProof} className="space-y-3.5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
              3. Confirmez en 1 clic (aucune capture demandée)
            </p>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Votre numéro {channelLabel} utilisé pour l&apos;envoi *
              </label>
              <input
                type="tel"
                required
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                placeholder="Ex. +221 77 123 45 67"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#b8924a] focus:bg-white outline-none"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Ce numéro nous permet d&apos;identifier immédiatement votre transfert sans vous demander de capture d&apos;écran.
              </p>
            </div>

            {submitError && (
              <p className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-2xl bg-black hover:bg-neutral-800 text-[#f0d999] font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Enregistrement…
                </>
              ) : (
                <>
                  <CheckCircle2 size={17} /> J&apos;ai effectué le paiement ({data.amount.toLocaleString("fr-FR")} FCFA)
                </>
              )}
            </button>
          </form>

          <p className="text-[11px] text-gray-400 text-center flex items-center justify-center gap-1.5">
            <ShieldCheck size={13} className="text-[#8a6a2f]" />
            Vérification rapide en environ {waitMinutes} minute{waitMinutes > 1 ? "s" : ""} · aucune capture requise
          </p>
        </div>
      </div>
    </main>
  );
}

export default function DirectPaymentPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 flex items-center justify-center py-28 bg-[#faf7f2]">
          <Loader2 className="w-10 h-10 animate-spin text-[#b8924a]" />
        </main>
      }
    >
      <DirectCheckoutContent />
    </Suspense>
  );
}
