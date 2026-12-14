"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Sparkles,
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

const DARK_VELVET_STYLE: React.CSSProperties = {
  backgroundColor: "#16100b",
  backgroundImage:
    "radial-gradient(120% 90% at 100% 0%, rgba(212,175,55,0.22) 0%, transparent 58%), linear-gradient(145deg, #241911 0%, #16100b 55%, #0d0805 100%)",
};

function destination(d: DirectCheckoutData): { href: string; label: string } {
  if (d.purpose === "invitation") return { href: `/dashboard/events/${d.targetId}`, label: "Accéder à mon tableau de bord" };
  if (d.purpose === "carte") return { href: `/carte/${d.targetId}`, label: "Voir et partager ma carte" };
  return { href: "/prestataire/publicite", label: "Voir ma campagne" };
}

function onlyDigits(phone: string): string {
  return String(phone || "").replace(/\D/g, "");
}

function normalizeLocalDigits(phone: string): string {
  const d = onlyDigits(phone);
  return d.length >= 9 ? d.slice(-9) : d;
}

/** Formate proprement un numéro sénégalais (+221 71 151 80 16) pour une lecture immédiate. */
function formatReadablePhone(raw: string): string {
  const clean = String(raw || "").trim();
  const d = onlyDigits(clean);
  if (d.length === 12 && d.startsWith("221")) {
    return `+221 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`;
  }
  if (d.length === 9 && /^(70|71|75|76|77|78)/.test(d)) {
    return `+221 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)}`;
  }
  return clean;
}

function waDigits(phone: string): string {
  const digits = onlyDigits(phone);
  if (!digits) return "";
  if (digits.length === 9 && /^(70|71|75|76|77|78)/.test(digits)) return `221${digits}`;
  return digits;
}

function BrandHeader() {
  return (
    <div className="flex flex-col items-center justify-center pt-2 pb-1">
      <Link href="/" className="inline-flex items-center">
        <Image
          src="/logo-horizontal-dark.png"
          alt="Evenium"
          width={145}
          height={38}
          priority
          className="h-8 w-auto object-contain"
        />
      </Link>
    </div>
  );
}

function DirectCheckoutContent() {
  const params = useSearchParams();
  const id = params.get("id") || "";

  const [data, setData] = useState<DirectCheckoutData | null | undefined>(undefined);
  const [channel, setChannel] = useState<DirectChannel>("wave");
  const [senderPhone, setSenderPhone] = useState("");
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

  useEffect(() => {
    let active = true;
    load().then((res) => {
      if (!active || !res) return;
      const hasWave = Boolean(res.merchant.waveNumber);
      const hasOm = Boolean(res.merchant.omNumber);
      if (res.method === "orange_money" && hasOm) setChannel("orange_money");
      else if (hasWave) setChannel("wave");
      else if (hasOm) setChannel("orange_money");
      if (res.senderPhone) setSenderPhone(res.senderPhone);
    });
    return () => {
      active = false;
    };
  }, [load]);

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

    const activeMerchantNumber = channel === "wave" ? data.merchant.waveNumber : data.merchant.omNumber;
    const typedNorm = normalizeLocalDigits(senderPhone);
    const merchantNorm = normalizeLocalDigits(activeMerchantNumber);

    if (typedNorm && merchantNorm && typedNorm === merchantNorm) {
      setSubmitError(
        `Ce numéro est le numéro bénéficiaire Evenium. Veuillez saisir VOTRE propre numéro ${channel === "wave" ? "Wave" : "Orange Money"} depuis lequel vous avez envoyé le paiement.`,
      );
      return;
    }

    setSubmitting(true);
    const res = await submitDirectPaymentProofAction({
      id: data.id,
      channel,
      senderPhone,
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
          }
        : prev,
    );
  };

  const handleRetry = async () => {
    if (!data) return;
    setRetrying(true);
    setSubmitError("");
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
      <main className="min-h-dvh flex items-center justify-center px-4 py-20 bg-[#f8f5ef]">
        <div className="text-center space-y-3">
          <Loader2 className="w-9 h-9 mx-auto text-[#b8924a] animate-spin" />
          <p className="text-sm text-[#5c4f42]">Préparation de votre espace de validation…</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="min-h-dvh flex flex-col items-center justify-center px-4 py-16 bg-[#f8f5ef] gap-6">
        <BrandHeader />
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#e6dcc8] shadow-lg p-8 text-center">
          <XCircle className="w-12 h-12 mx-auto text-stone-300" />
          <h1 className="font-serif text-2xl text-[#1b140e] mt-4">Paiement introuvable</h1>
          <p className="text-sm text-[#6b5d50] mt-2">Ce lien de paiement est invalide ou a expiré.</p>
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
      <main className="min-h-dvh flex flex-col items-center justify-center px-4 py-14 pb-28 bg-[#f8f5ef] gap-5">
        <BrandHeader />
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#e6dcc8] shadow-xl p-7 sm:p-9 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9 text-emerald-600" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
              <Sparkles size={11} /> Accès débloqué
            </span>
            <h1 className="font-serif text-3xl text-[#1b140e] mt-3">Paiement validé !</h1>
            <p className="text-sm text-[#5c4f42] mt-2">
              {data.label} · <strong className="text-[#1b140e]">{data.amount.toLocaleString("fr-FR")} FCFA</strong>
            </p>
          </div>
          <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 leading-relaxed">
            Votre commande est maintenant active. Vous pouvez consulter et partager votre invitation dès maintenant.
          </p>

          {data.purpose === "carte" && (
            <div className="text-left">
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
            style={{ backgroundColor: "#16100b", color: "#f5deb3" }}
            className="w-full inline-flex items-center justify-center gap-2 py-4 rounded-2xl font-bold text-sm transition-opacity hover:opacity-95 shadow-md"
          >
            <span>{dest.label}</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </main>
    );
  }

  // 2. PAIEMENT REFUSÉ / ANNULÉ
  if (data.status === "failed") {
    return (
      <main className="min-h-dvh flex flex-col items-center justify-center px-4 py-14 pb-28 bg-[#f8f5ef] gap-5">
        <BrandHeader />
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#e6dcc8] shadow-xl p-7 sm:p-8 text-center">
          <XCircle className="w-14 h-14 mx-auto text-red-500" />
          <h1 className="font-serif text-2xl text-[#1b140e] mt-4">Paiement non validé</h1>
          <p className="text-sm text-[#5c4f42] mt-2">
            {data.failureReason || "Nous n'avons pas pu confirmer la réception du transfert."}
          </p>
          <button
            type="button"
            disabled={retrying}
            onClick={handleRetry}
            style={{ backgroundColor: "#16100b", color: "#f5deb3" }}
            className="mt-6 w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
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

  const hasWave = Boolean(data.merchant.waveNumber);
  const hasOm = Boolean(data.merchant.omNumber);
  const activeNumber = channel === "wave" ? data.merchant.waveNumber : data.merchant.omNumber;
  const formattedNumber = formatReadablePhone(activeNumber);
  const waTarget = waDigits(data.merchant.whatsappNumber || data.merchant.waveNumber || data.merchant.omNumber);
  const channelLabel = channel === "wave" ? "Wave" : "Orange Money";
  const isWave = channel === "wave";
  const waitMinutes = data.merchant.waitMinutes || 5;

  const waMessage = [
    `Bonjour ${data.merchant.holderName || "Evenium"} 👋`,
    `J'ai une question concernant mon paiement ${channelLabel} :`,
    `• Référence : ${data.referenceCode}`,
    `• Commande : ${data.label}`,
    `• Montant : ${data.amount.toLocaleString("fr-FR")} FCFA`,
    senderPhone ? `• Mon numéro de validation : ${senderPhone}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const waHref = waTarget ? `https://wa.me/${waTarget}?text=${encodeURIComponent(waMessage)}` : "";

  // 3. PAIEMENT SIGNALÉ — ÉCRAN D'ATTENTE HAUTE LISIBILITÉ
  if (data.submittedAt) {
    return (
      <main className="min-h-dvh flex flex-col items-center justify-center px-4 py-10 pb-28 bg-[#f8f5ef] gap-5">
        <BrandHeader />
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#e6dcc8] shadow-xl overflow-hidden">
          <div style={DARK_VELVET_STYLE} className="px-6 py-7 text-center">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center mx-auto"
              style={{ backgroundColor: "rgba(212,175,55,0.18)", border: "1px solid rgba(245,222,179,0.45)" }}
            >
              <Clock className="w-7 h-7" style={{ color: "#f5deb3" }} />
            </div>
            <span
              className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
              style={{ backgroundColor: "rgba(255,255,255,0.12)", color: "#f5deb3", border: "1px solid rgba(245,222,179,0.3)" }}
            >
              <Loader2 size={11} className="animate-spin" /> Vérification en cours
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl mt-3 font-semibold" style={{ color: "#ffffff" }}>
              Merci ! Paiement signalé
            </h1>
          </div>

          <div className="p-6 sm:p-7 space-y-5 text-center">
            <p className="text-sm text-[#3d3127] leading-relaxed">
              Merci de patienter environ <strong className="text-[#1b140e]">{waitMinutes} minute{waitMinutes > 1 ? "s" : ""}</strong> le temps que notre équipe confirme la réception de votre transfert{" "}
              <strong className="text-[#1b140e]">{channelLabel}</strong> de{" "}
              <strong className="text-[#1b140e]">{data.amount.toLocaleString("fr-FR")} FCFA</strong>.
            </p>

            <div className="rounded-2xl bg-[#fbf8f2] border border-[#e6dcc8] p-4 text-left space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#786a5c]">Référence</span>
                <span className="font-mono font-bold text-[#1b140e]">{data.referenceCode}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#786a5c]">Commande</span>
                <span className="font-semibold text-[#1b140e] text-right">{data.label}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#786a5c]">Votre numéro de validation</span>
                <span className="font-mono font-bold text-[#1b140e]">{formatReadablePhone(data.senderPhone)}</span>
              </div>
            </div>

            <p className="text-xs text-[#6b5d50] leading-relaxed">
              <strong className="text-[#1b140e]">Aucune capture d&apos;écran n&apos;est nécessaire.</strong> Cette page activera votre accès toute seule dès validation, ou vous pouvez rejoindre votre espace dès maintenant.
            </p>

            <div className="space-y-3 pt-1">
              <Link
                href={
                  data.purpose === "invitation"
                    ? `/dashboard/events/${data.targetId}`
                    : data.purpose === "campagne"
                      ? "/prestataire/publicite"
                      : "/cartes/retrouver"
                }
                style={{ backgroundColor: "#16100b", color: "#f5deb3" }}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-bold text-sm transition-opacity hover:opacity-95"
              >
                <span>
                  {data.purpose === "carte"
                    ? "Retrouver ma carte"
                    : data.purpose === "campagne"
                      ? "Aller sur mes campagnes"
                      : "Aller sur mon tableau de bord"}
                </span>
                <ArrowRight size={15} />
              </Link>

              <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-xs">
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
        </div>
      </main>
    );
  }

  // 4. ÉCRAN PRINCIPAL — DESIGN HAUTE COUTURE & LISIBILITÉ IRRÉPROCHABLE
  return (
    <main className="min-h-dvh flex flex-col items-center px-4 pt-6 pb-28 sm:py-12 bg-[#f8f5ef]">
      <div className="w-full max-w-[460px] space-y-4">
        <BrandHeader />

        {/* CARTE RÉCAPITULATIVE NOIR VELOURS & OR — CONTRASTE GARANTI */}
        <section
          style={{ ...DARK_VELVET_STYLE, borderColor: "rgba(212,175,55,0.38)" }}
          className="rounded-3xl p-5 sm:p-6 shadow-xl border"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.22em] font-bold"
              style={{ color: "#e6c785" }}
            >
              <Sparkles size={12} /> Finalisation Evenium
            </span>
            <button
              type="button"
              onClick={() => copyText(data.referenceCode, "ref")}
              style={{
                backgroundColor: "rgba(255,255,255,0.12)",
                color: "#fff7e6",
                borderColor: "rgba(230,199,133,0.35)",
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono font-bold cursor-pointer transition-opacity hover:opacity-90"
              title="Copier la référence"
            >
              {copiedKey === "ref" ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
              {data.referenceCode}
            </button>
          </div>

          <p
            className="text-sm sm:text-base font-semibold mt-3 leading-snug"
            style={{ color: "#ffffff" }}
          >
            {data.label}
          </p>

          <div
            className="mt-4 pt-4 flex items-end justify-between gap-3"
            style={{ borderTop: "1px solid rgba(255,255,255,0.14)" }}
          >
            <div>
              <span
                className="block text-[10px] uppercase tracking-[0.18em] font-semibold"
                style={{ color: "rgba(255,255,255,0.68)" }}
              >
                Montant à régler
              </span>
              <p className="font-serif text-3xl sm:text-4xl font-bold mt-0.5 leading-none" style={{ color: "#f6dfaa" }}>
                {data.amount.toLocaleString("fr-FR")}{" "}
                <span className="text-base font-sans font-bold" style={{ color: "#ffffff" }}>
                  FCFA
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText(String(data.amount), "amount")}
              style={{
                backgroundColor: "rgba(255,255,255,0.14)",
                color: "#ffffff",
                borderColor: "rgba(255,255,255,0.22)",
              }}
              className="px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
            >
              {copiedKey === "amount" ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              {copiedKey === "amount" ? "Copié" : "Copier"}
            </button>
          </div>
        </section>

        {/* CARTE PRINCIPALE BLANCHE — 2 ÉTAPES ULTRA CLAIRES */}
        <section className="bg-white rounded-3xl border border-[#e6dcc8] shadow-lg p-5 sm:p-6 space-y-6">
          {/* Sélecteur Wave / Orange Money */}
          {hasWave && hasOm && (
            <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#f7f3eb] border border-[#e6dcc8]">
              <button
                type="button"
                onClick={() => {
                  setChannel("wave");
                  setSubmitError("");
                }}
                style={
                  isWave
                    ? { backgroundColor: "#1294E6", color: "#ffffff" }
                    : { backgroundColor: "transparent", color: "#4a3f35" }
                }
                className="py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
              >
                <Smartphone size={15} /> Wave
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannel("orange_money");
                  setSubmitError("");
                }}
                style={
                  !isWave
                    ? { backgroundColor: "#F25C05", color: "#ffffff" }
                    : { backgroundColor: "transparent", color: "#4a3f35" }
                }
                className="py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
              >
                <Smartphone size={15} /> Orange Money
              </button>
            </div>
          )}

          {/* ÉTAPE 1 : TRANSFERT VERS EVENIUM */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span
                style={{ backgroundColor: "#16100b", color: "#f6dfaa" }}
                className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0"
              >
                1
              </span>
              <h2 className="font-serif text-base sm:text-lg font-bold text-[#1b140e]">
                Envoyez {data.amount.toLocaleString("fr-FR")} FCFA par {channelLabel}
              </h2>
            </div>

            <div
              className="rounded-2xl border p-4 space-y-2.5"
              style={
                isWave
                  ? { backgroundColor: "#f2f9ff", borderColor: "#b8dff8" }
                  : { backgroundColor: "#fff6f0", borderColor: "#ffd3b6" }
              }
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className="font-bold uppercase tracking-wider"
                  style={{ color: isWave ? "#0a67a3" : "#bd4700" }}
                >
                  Compte bénéficiaire {data.merchant.holderName}
                </span>
                <span className="font-bold text-[#5c4f42]">{channelLabel}</span>
              </div>

              {activeNumber && (
                <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-stone-200 px-3.5 py-3 shadow-2xs">
                  <span className="font-mono text-base sm:text-lg font-extrabold text-[#111111] tracking-wide select-all">
                    {formattedNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(activeNumber.replace(/\s+/g, ""), "phone")}
                    style={{
                      backgroundColor: copiedKey === "phone" ? "#059669" : isWave ? "#1294E6" : "#F25C05",
                      color: "#ffffff",
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-opacity hover:opacity-90 cursor-pointer shrink-0"
                  >
                    {copiedKey === "phone" ? <Check size={14} /> : <Copy size={14} />}
                    {copiedKey === "phone" ? "Copié !" : "Copier"}
                  </button>
                </div>
              )}

              {data.merchant.instructions && (
                <p className="text-xs text-[#5c4f42] leading-relaxed pt-0.5">{data.merchant.instructions}</p>
              )}
            </div>
          </div>

          <div className="border-t border-dashed border-[#e6dcc8]" />

          {/* ÉTAPE 2 : NUMÉRO DE VALIDATION DU CLIENT */}
          <form onSubmit={handleSubmitProof} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span
                style={{ backgroundColor: "#b8924a", color: "#ffffff" }}
                className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0"
              >
                2
              </span>
              <h2 className="font-serif text-base sm:text-lg font-bold text-[#1b140e]">
                Renseignez votre numéro de validation
              </h2>
            </div>

            <div className="rounded-2xl bg-[#fbf8f2] border border-[#e6dcc8] p-4 space-y-2.5">
              <label htmlFor="sender-validation-phone" className="block text-xs font-bold text-[#2b2118]">
                Votre numéro {channelLabel} utilisé pour l&apos;envoi <span className="text-red-600">*</span>
              </label>
              <input
                id="sender-validation-phone"
                type="tel"
                required
                value={senderPhone}
                onChange={(e) => {
                  setSenderPhone(e.target.value);
                  if (submitError) setSubmitError("");
                }}
                placeholder="Ex. 77 123 45 67"
                autoComplete="tel"
                className="w-full bg-white border-2 border-[#dfd3bc] focus:border-[#b8924a] rounded-xl px-4 py-3 text-base font-mono font-bold text-[#111111] placeholder:font-sans placeholder:font-normal placeholder:text-stone-400 outline-none transition-all"
              />
              <p className="text-[11px] text-[#6b5d50] leading-relaxed">
                Saisissez <strong className="text-[#1b140e]">votre propre numéro</strong> (celui depuis lequel vous venez d&apos;envoyer les{" "}
                {data.amount.toLocaleString("fr-FR")} FCFA) — aucune capture d&apos;écran n&apos;est demandée.
              </p>
            </div>

            {submitError && (
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-500" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              style={{ backgroundColor: "#16100b", color: "#f6dfaa" }}
              className="w-full py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Validation en cours…
                </>
              ) : (
                <>
                  <CheckCircle2 size={17} /> J&apos;ai effectué le paiement · Valider
                </>
              )}
            </button>
          </form>

          <p className="text-[11px] text-[#786a5c] text-center flex items-center justify-center gap-1.5">
            <ShieldCheck size={13} className="text-[#8a6a2f]" />
            Activation rapide en ~{waitMinutes} min · Sans capture d&apos;écran
          </p>
        </section>
      </div>
    </main>
  );
}

export default function DirectPaymentPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh flex items-center justify-center py-28 bg-[#f8f5ef]">
          <Loader2 className="w-10 h-10 animate-spin text-[#b8924a]" />
        </main>
      }
    >
      <DirectCheckoutContent />
    </Suspense>
  );
}
