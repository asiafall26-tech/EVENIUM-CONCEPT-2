"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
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

function waDigits(phone: string): string {
  const digits = onlyDigits(phone);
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

  // Rafraîchissement automatique UNIQUEMENT après que le client a validé son transfert (et en pause si onglet masqué)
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

    // Empêcher la confusion classique : le client saisit le numéro Evenium au lieu du sien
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
      <main className="flex-1 flex items-center justify-center px-4 py-28 bg-[#faf7f2]">
        <div className="text-center space-y-3">
          <Loader2 className="w-10 h-10 mx-auto text-[#b8924a] animate-spin" />
          <p className="text-sm text-gray-500">Préparation de votre espace de validation…</p>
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
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#eadfca] shadow-xl p-7 sm:p-9 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9 text-emerald-600" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
              <Sparkles size={11} /> Accès débloqué
            </span>
            <h1 className="font-serif text-3xl text-gray-900 mt-3">Paiement validé !</h1>
            <p className="text-sm text-gray-600 mt-2">
              {data.label} · <strong>{data.amount.toLocaleString("fr-FR")} FCFA</strong>
            </p>
          </div>
          <p className="text-xs text-emerald-800 bg-emerald-50/80 border border-emerald-200/70 rounded-2xl px-4 py-3 leading-relaxed">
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
            className="w-full inline-flex items-center justify-center gap-2 py-4 rounded-2xl bg-[#18120d] hover:bg-black text-[#f0d999] font-bold text-sm transition-colors shadow-md"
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
            className="mt-6 w-full py-3.5 rounded-2xl bg-[#18120d] text-[#f0d999] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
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

  // 3. PAIEMENT SIGNALÉ PAR LE CLIENT — ÉCRAN D'ATTENTE ÉLÉGANT & RASSURANT
  if (data.submittedAt) {
    return (
      <main className="flex-1 flex items-center justify-center px-4 py-20 sm:py-24 bg-[#faf7f2]">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#eadfca] shadow-xl overflow-hidden">
          <div className="bg-gradient-to-br from-[#1f160f] via-[#18120d] to-[#110c08] px-6 py-7 text-center text-white">
            <div className="w-14 h-14 rounded-full bg-[#b8924a]/20 border border-[#d9c08c]/40 flex items-center justify-center mx-auto">
              <Clock className="w-7 h-7 text-[#f3e5ab]" />
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-[#f3e5ab] uppercase tracking-wider">
              <Loader2 size={11} className="animate-spin" /> Vérification en cours
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl text-white mt-3">Merci ! Votre demande est enregistrée</h1>
          </div>

          <div className="p-6 sm:p-7 space-y-5 text-center">
            <p className="text-sm text-gray-700 leading-relaxed">
              Merci de patienter environ <strong>{waitMinutes} minute{waitMinutes > 1 ? "s" : ""}</strong> le temps que notre équipe confirme la réception de votre transfert{" "}
              <strong>{channelLabel}</strong> de <strong>{data.amount.toLocaleString("fr-FR")} FCFA</strong>.
            </p>

            <div className="rounded-2xl bg-[#fbf8f2] border border-[#eadfca] p-4 text-left space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Référence</span>
                <span className="font-mono font-bold text-gray-900">{data.referenceCode}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Commande</span>
                <span className="font-semibold text-gray-900 text-right">{data.label}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Votre numéro de validation</span>
                <span className="font-mono font-bold text-gray-900">{data.senderPhone}</span>
              </div>
            </div>

            <p className="text-xs text-gray-500 leading-relaxed">
              <strong>Aucune capture d&apos;écran n&apos;est nécessaire.</strong> Cette page activera votre accès toute seule dès validation, ou vous pouvez rejoindre votre espace dès maintenant.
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
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-[#18120d] hover:bg-black text-[#f0d999] font-bold text-sm transition-colors"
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

              <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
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

  // 4. ÉCRAN PRINCIPAL DE VALIDATION WAVE & ORANGE MONEY (DESIGN ÉPURÉ EN 2 ÉTAPES LIMPIDES)
  return (
    <main className="flex-1 flex items-center justify-center px-4 py-14 sm:py-20 bg-[#faf7f2]">
      <div className="w-full max-w-lg space-y-5">
        {/* Carte Récapitulatif Haute Couture */}
        <div className="bg-gradient-to-br from-[#231912] via-[#17110c] to-[#0f0a07] text-white rounded-3xl p-6 sm:p-7 shadow-xl border border-[#b8924a]/30">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] text-[#d9c08c] font-semibold">
              <Sparkles size={12} /> Finalisation Evenium
            </span>
            <button
              type="button"
              onClick={() => copyText(data.referenceCode, "ref")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-mono font-bold text-[#f3e5ab] cursor-pointer transition-colors"
              title="Copier la référence"
            >
              {copiedKey === "ref" ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
              {data.referenceCode}
            </button>
          </div>

          <p className="text-sm text-white/85 font-medium mt-3 leading-snug">{data.label}</p>

          <div className="mt-4 pt-4 border-t border-white/10 flex items-baseline justify-between gap-3">
            <div>
              <span className="block text-[10px] uppercase tracking-widest text-white/50">Montant à régler</span>
              <p className="font-serif text-3xl sm:text-4xl font-bold text-[#f3e5ab] mt-0.5">
                {data.amount.toLocaleString("fr-FR")}{" "}
                <span className="text-base font-sans font-semibold text-white/80">FCFA</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText(String(data.amount), "amount")}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white/90 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copiedKey === "amount" ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              {copiedKey === "amount" ? "Copié" : "Copier"}
            </button>
          </div>
        </div>

        {/* Conteneur principal blanc */}
        <div className="bg-white rounded-3xl border border-[#eadfca] shadow-lg p-6 sm:p-7 space-y-6">
          {/* Sélecteur Wave / Orange Money */}
          {hasWave && hasOm && (
            <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-[#faf7f2] border border-[#eadfca]/80">
              <button
                type="button"
                onClick={() => {
                  setChannel("wave");
                  setSubmitError("");
                }}
                className={`py-3 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  isWave
                    ? "bg-[#1DA1F2] text-white shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Smartphone size={15} /> Wave
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannel("orange_money");
                  setSubmitError("");
                }}
                className={`py-3 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  !isWave
                    ? "bg-[#FF6600] text-white shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Smartphone size={15} /> Orange Money
              </button>
            </div>
          )}

          {/* ÉTAPE 1 : NUMÉRO BÉNÉFICIAIRE EVENIUM */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#18120d] text-[#f3e5ab] text-xs font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <h2 className="text-sm font-bold text-gray-950">
                Envoyez {data.amount.toLocaleString("fr-FR")} FCFA par {channelLabel}
              </h2>
            </div>

            <div
              className={`rounded-2xl border p-4 sm:p-5 space-y-2.5 ${
                isWave
                  ? "border-[#1DA1F2]/30 bg-[#f4fbff]"
                  : "border-[#FF6600]/30 bg-[#fff8f3]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className={`font-bold uppercase tracking-wider ${isWave ? "text-[#0b6ea9]" : "text-[#c74f00]"}`}>
                  Compte bénéficiaire {data.merchant.holderName}
                </span>
                <span className="font-semibold text-gray-500">{channelLabel}</span>
              </div>

              {activeNumber && (
                <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-gray-200/90 px-4 py-3 shadow-2xs">
                  <span className="font-mono text-lg sm:text-xl font-extrabold text-gray-950 tracking-wide select-all">
                    {activeNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(activeNumber.replace(/\s+/g, ""), "phone")}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      copiedKey === "phone"
                        ? "bg-emerald-600 text-white"
                        : isWave
                          ? "bg-[#1DA1F2] hover:bg-[#148cd6] text-white"
                          : "bg-[#FF6600] hover:bg-[#e05a00] text-white"
                    }`}
                  >
                    {copiedKey === "phone" ? <Check size={14} /> : <Copy size={14} />}
                    {copiedKey === "phone" ? "Copié !" : "Copier"}
                  </button>
                </div>
              )}

              {data.merchant.instructions && (
                <p className="text-xs text-gray-600 leading-relaxed pt-0.5">{data.merchant.instructions}</p>
              )}
            </div>
          </div>

          <div className="border-t border-dashed border-[#eadfca]" />

          {/* ÉTAPE 2 : NUMÉRO DE VALIDATION DU CLIENT */}
          <form onSubmit={handleSubmitProof} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#b8924a] text-white text-xs font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <h2 className="text-sm font-bold text-gray-950">
                Renseignez votre numéro de validation
              </h2>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sender-validation-phone" className="block text-xs font-bold text-gray-800">
                Votre numéro {channelLabel} utilisé pour effectuer le paiement <span className="text-red-500">*</span>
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
                className="w-full bg-[#faf8f5] border-2 border-[#e4d8c4] focus:border-[#b8924a] focus:bg-white rounded-2xl px-4 py-3.5 text-base font-mono font-semibold text-gray-950 placeholder:font-sans placeholder:font-normal placeholder:text-gray-400 outline-none transition-all"
              />
              <p className="text-[11px] text-gray-500 leading-relaxed">
                Saisissez <strong>votre propre numéro</strong> (celui depuis lequel vous venez d&apos;envoyer les{" "}
                {data.amount.toLocaleString("fr-FR")} FCFA) pour que nous puissions valider votre accès immédiatement, sans capture d&apos;écran.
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
              className="w-full py-4 rounded-2xl bg-[#18120d] hover:bg-black text-[#f0d999] font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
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

          <p className="text-[11px] text-gray-400 text-center flex items-center justify-center gap-1.5 pt-1">
            <ShieldCheck size={13} className="text-[#8a6a2f]" />
            Activation en environ {waitMinutes} minute{waitMinutes > 1 ? "s" : ""} · Aucune capture demandée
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
