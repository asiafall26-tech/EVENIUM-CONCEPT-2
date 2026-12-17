"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  MessageCircle,
  MessageSquare,
  Copy,
  Check,
  ExternalLink,
  Edit3,
  CheckCheck,
  RotateCcw,
  Save,
  Loader2,
  Eye,
} from "lucide-react";
import {
  detectInvitationContext,
  generateAccompanimentMessage,
  resolveCatalogModelName,
  sanitizeEventNameForMessage,
  type AccompanimentTone,
} from "@/lib/accompanimentMessages";
import { createClient } from "@/utils/supabase/client";
import { BUILTIN_CUSTOM_MODELS, fetchCustomModel, isCustomModelId, slugOfModelId } from "@/lib/customModels";
import { saveEventAccompanimentMessageAction } from "@/app/actions/personalTrackingActions";
import { detectPersonalKind, personalKindLabel } from "@/lib/personalCardMode";

interface WhatsAppShareWidgetProps {
  eventId: string;
  eventName: string;
  eventType?: string;
  date?: string;
  time?: string;
  location?: string;
  modelId?: string;
  format?: string;
  coverImage?: string;
  shareUrl: string;
  initialMessage?: string | null;
  defaultTone?: AccompanimentTone;
  className?: string;
}

export function resolveModelThumbnail(modelId?: string, coverImage?: string): string {
  if (coverImage && (coverImage.startsWith("http") || coverImage.startsWith("/"))) {
    return coverImage;
  }
  const mid = (modelId || "").toLowerCase();
  if (modelId && isCustomModelId(modelId)) {
    const builtin = BUILTIN_CUSTOM_MODELS.find((m) => m.slug === slugOfModelId(modelId));
    if (builtin?.cover_url) return builtin.cover_url;
  }
  if (mid.includes("sceau")) return "/invit-sceau-dor-cover.jpg";
  if (mid.includes("ivoire")) return "/invit-ivoire-cover.jpg";
  if (mid.includes("rose-or")) return "/invit-rose-or-cover.jpg";
  if (mid.includes("anniversaire")) return "/invit-anniversaire-cover.jpg";
  return "/invit-velours-cover.jpg";
}

function formatEventDate(dateStr?: string): string {
  if (!dateStr || dateStr === "À définir") return "";
  try {
    const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00` : dateStr);
    if (!Number.isNaN(parsed.getTime())) {
      const formatted = parsed.toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      return formatted.charAt(0).toUpperCase() + formatted.slice(1);
    }
  } catch {}
  return dateStr;
}

function withShareLink(text: string, shareUrl: string): string {
  const clean = text.trim();
  if (!clean) return shareUrl;
  if (clean.includes(shareUrl) || /https?:\/\/\S+/i.test(clean)) return clean;
  return `${clean}\n\n${shareUrl}`;
}

export default function WhatsAppShareWidget({
  eventId,
  eventName,
  eventType = "Mariage",
  date,
  time,
  location,
  modelId,
  format,
  coverImage,
  shareUrl,
  initialMessage,
  defaultTone,
  className = "",
}: WhatsAppShareWidgetProps) {
  const personalKind = detectPersonalKind({ type: eventType, invitationModelId: modelId });
  const catalogModelName = useMemo(() => resolveCatalogModelName(modelId), [modelId]);
  const invCtx = useMemo(
    () =>
      detectInvitationContext({
        modelId,
        modelName: catalogModelName,
        serviceType: format,
        eventType,
        eventName,
        location,
      }),
    [modelId, catalogModelName, format, eventType, eventName, location],
  );
  const initialTone: AccompanimentTone = defaultTone || invCtx.defaultTone;

  const [tone, setTone] = useState<AccompanimentTone>(initialTone);
  const [isEditing, setIsEditing] = useState(false);
  const [hasCustomSaved, setHasCustomSaved] = useState<boolean>(Boolean(initialMessage && initialMessage.trim()));
  const [messageText, setMessageText] = useState<string>(() => (initialMessage || "").trim());
  const [draftText, setDraftText] = useState<string>(() => (initialMessage || "").trim());
  const [savingMsg, setSavingMsg] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [imgFallback, setImgFallback] = useState(false);

  const formattedDate = useMemo(() => formatEventDate(date), [date]);

  const [customCover, setCustomCover] = useState<string | null>(null);
  useEffect(() => {
    if (coverImage || !modelId || !isCustomModelId(modelId)) return;
    let cancelled = false;
    fetchCustomModel(createClient(), slugOfModelId(modelId)).then((m) => {
      if (!cancelled && m?.cover_url) setCustomCover(m.cover_url);
    });
    return () => {
      cancelled = true;
    };
  }, [modelId, coverImage]);

  const fallbackThumb = useMemo(
    () => resolveModelThumbnail(modelId, coverImage || customCover || undefined),
    [modelId, coverImage, customCover],
  );
  const usesSmartOg = !imgFallback && /^[0-9a-f-]{36}$|^c_/i.test(eventId);
  const thumbnail = useMemo(() => {
    if (usesSmartOg) return `/api/og/${eventId}?v=2`;
    return fallbackThumb;
  }, [eventId, fallbackThumb, usesSmartOg]);

  const previewTitle = useMemo(() => {
    const cleanForPreview = sanitizeEventNameForMessage(eventName, catalogModelName, modelId);
    if (personalKind === "mot_doux") return cleanForPreview || "Un mot doux pour toi";
    if (personalKind === "couple") return cleanForPreview || "Une invitation secrète pour nous deux";
    if (personalKind === "voeu") return cleanForPreview || "Un vœu spécial pour toi";

    if (!cleanForPreview) {
      if (eventType.toLowerCase().includes("mariage")) return "Invitation de mariage";
      if (eventType.toLowerCase().includes("anniversaire")) return "Invitation d'anniversaire";
      if (eventType.toLowerCase().includes("bapt")) return "Invitation de baptême";
      return "Votre invitation";
    }
    const cleanName = cleanForPreview.replace(/^(mariage|baptême|bapteme|anniversaire)\s*[·:\-]?\s*(de\s+|d['’]\s*)?/i, "").trim();
    if (eventType.toLowerCase().includes("mariage")) {
      return `Mariage de ${cleanName || cleanForPreview}`;
    }
    if (eventType.toLowerCase().includes("anniversaire")) {
      return `Anniversaire de ${cleanName || cleanForPreview}`;
    }
    if (eventType.toLowerCase().includes("bapt")) {
      return `Baptême de ${cleanName || cleanForPreview}`;
    }
    return cleanForPreview;
  }, [eventName, catalogModelName, modelId, eventType, personalKind]);

  const previewSubtitle = useMemo(() => {
    if (personalKind === "mot_doux") return "Touchez pour ouvrir votre mot doux";
    if (personalKind === "couple") return "Touchez pour découvrir l'invitation";
    if (personalKind === "voeu") return "Touchez pour découvrir cette attention";
    const loc = location && location !== "À définir" ? location : "";
    if (loc && formattedDate) return `${formattedDate} · ${loc}`;
    if (formattedDate) return formattedDate;
    if (loc) return loc;
    return "Touchez pour ouvrir l'invitation";
  }, [location, formattedDate, personalKind]);

  const domain = useMemo(() => {
    try {
      if (typeof window !== "undefined") return window.location.host;
    } catch {}
    return "evenium.app";
  }, []);

  const generatedMessage = useMemo(() => {
    if (personalKind === "mot_doux") {
      if (tone === "court") return `Un petit mot doux rien que pour toi ✨\n${shareUrl}`;
      if (tone === "prestige") return `J'ai pris le temps d'écrire quelques mots qui me tiennent à cœur… Ouvre ta lettre ici ✨\n\n${shareUrl}`;
      return `J'ai écrit un petit mot doux pour toi ❤️\nDécouvre-le ici :\n${shareUrl}`;
    }
    if (personalKind === "couple") {
      if (tone === "court") return `Une surprise pour nous deux ❤️\n${shareUrl}`;
      if (tone === "prestige") return `Une invitation rien que pour nous deux… Ouvre-la vite ✨\n\n${shareUrl}`;
      return `J'ai préparé une petite invitation secrète pour nous deux ❤️\nDécouvre-la ici :\n${shareUrl}`;
    }
    if (personalKind === "voeu") {
      if (tone === "court") return `Une petite attention pour toi ✨\n${shareUrl}`;
      if (tone === "prestige") return `Tous mes plus beaux vœux dans cette carte préparée spécialement pour toi ✨\n\n${shareUrl}`;
      return `J'ai une petite surprise pour toi ✨\nDécouvre mon vœu ici :\n${shareUrl}`;
    }
    return generateAccompanimentMessage({
      modelId,
      modelName: catalogModelName,
      isStatic: invCtx.isStatic,
      serviceType: format || eventType,
      eventType,
      eventName,
      dateFormatted: formattedDate,
      time: time && time !== "À définir" ? time : undefined,
      location: location && location !== "À définir" ? location : undefined,
      link: shareUrl,
      tone,
    });
  }, [personalKind, modelId, catalogModelName, invCtx.isStatic, format, eventType, eventName, formattedDate, time, location, shareUrl, tone]);

  // Initialiser le message si aucun message personnalisé n'était sauvegardé
  useEffect(() => {
    if (!hasCustomSaved) {
      setMessageText(generatedMessage);
      if (!isEditing) setDraftText(generatedMessage);
    }
  }, [generatedMessage, hasCustomSaved, isEditing]);

  // Synchroniser si initialMessage arrive après coup
  useEffect(() => {
    if (initialMessage && initialMessage.trim()) {
      const normalized = withShareLink(initialMessage, shareUrl);
      setHasCustomSaved(true);
      setMessageText(normalized);
      if (!isEditing) setDraftText(normalized);
    }
  }, [initialMessage, shareUrl, isEditing]);

  const activeMessageText = isEditing ? draftText : withShareLink(messageText || generatedMessage, shareUrl);

  const handleSelectTone = (nextTone: AccompanimentTone) => {
    setTone(nextTone);
    setHasCustomSaved(false);
    setIsEditing(false);
    setSaveFeedback(null);
  };

  const handleStartEdit = () => {
    setDraftText(activeMessageText);
    setIsEditing(true);
    setSaveFeedback(null);
  };

  const handleSaveCustomMessage = async () => {
    const cleaned = withShareLink(draftText, shareUrl);
    setMessageText(cleaned);
    setDraftText(cleaned);
    setHasCustomSaved(true);
    setIsEditing(false);

    if (/^[0-9a-f-]{36}$/i.test(eventId)) {
      setSavingMsg(true);
      const res = await saveEventAccompanimentMessageAction(eventId, cleaned);
      setSavingMsg(false);
      setSaveFeedback(res.ok ? "Message enregistré ✓" : res.error || "Erreur sauvegarde");
      setTimeout(() => setSaveFeedback(null), 3000);
    }
  };

  const handleResetMessage = async () => {
    setHasCustomSaved(false);
    setMessageText(generatedMessage);
    setDraftText(generatedMessage);
    setIsEditing(false);
    if (/^[0-9a-f-]{36}$/i.test(eventId)) {
      await saveEventAccompanimentMessageAction(eventId, generatedMessage).catch(() => {});
    }
    setSaveFeedback("Message réinitialisé");
    setTimeout(() => setSaveFeedback(null), 2500);
  };

  const handleCopyFullMessage = () => {
    navigator.clipboard?.writeText(activeMessageText).catch(() => {});
    setCopiedMessage(true);
    setTimeout(() => setCopiedMessage(false), 2200);
  };

  const handleCopyLinkOnly = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const whatsappHref = useMemo(
    () => `https://api.whatsapp.com/send?text=${encodeURIComponent(activeMessageText)}`,
    [activeMessageText],
  );

  const toneButtons: Array<{ id: AccompanimentTone; label: string }> = personalKind
    ? [
        { id: "chaleureux", label: "Tendre" },
        { id: "prestige", label: "Élégant" },
        { id: "court", label: "Court" },
      ]
    : invCtx.isBaptism
      ? [
          ...(invCtx.faith === "chretien"
            ? [
                { id: "chretien" as AccompanimentTone, label: "Chrétien" },
                { id: "musulman" as AccompanimentTone, label: "Musulman (Aqiqah)" },
              ]
            : [
                { id: "musulman" as AccompanimentTone, label: "Musulman (Aqiqah)" },
                { id: "chretien" as AccompanimentTone, label: "Chrétien" },
              ]),
          { id: "chaleureux", label: "Chaleureux" },
          { id: "court", label: "Court" },
        ]
      : invCtx.isMarriage
        ? [
            ...(invCtx.faith === "chretien"
              ? [
                  { id: "chretien" as AccompanimentTone, label: "Chrétien" },
                  { id: "musulman" as AccompanimentTone, label: "Musulman" },
                ]
              : [
                  { id: "musulman" as AccompanimentTone, label: "Musulman" },
                  { id: "chretien" as AccompanimentTone, label: "Chrétien" },
                ]),
            { id: "chaleureux", label: "Chaleureux" },
            { id: "prestige", label: "Solennel" },
            { id: "court", label: "Court" },
          ]
        : [
            { id: "chaleureux", label: "Chaleureux" },
            { id: "prestige", label: "Solennel" },
            { id: "court", label: "Court" },
          ];

  const widgetHeading = personalKind
    ? `Partager mon ${personalKindLabel(personalKind).toLowerCase()}`
    : "Partager l'invitation";

  return (
    <div className={`bg-white rounded-3xl border border-gray-200/90 shadow-sm overflow-hidden ${className}`}>
      {/* EN-TÊTE + STYLES RAPIDES */}
      <div className="p-4 sm:p-5 border-b border-gray-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif text-xl sm:text-2xl text-gray-950">{widgetHeading}</h3>
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#faf7f2] border border-[#eadfca] text-[#7a5e2b] text-xs font-bold hover:bg-[#f2e8d5] shrink-0"
          >
            <Eye size={13} /> Voir
          </a>
        </div>

        {/* Sélecteur de ton compact */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {toneButtons.map((b) => {
            const active = !hasCustomSaved && tone === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => handleSelectTone(b.id)}
                style={active ? { backgroundColor: "#1c140e", color: "#f0d999", borderColor: "#1c140e" } : undefined}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? "" : "bg-gray-50 border-gray-200 text-gray-600 hover:text-gray-900"
                }`}
              >
                {b.label}
              </button>
            );
          })}
          {hasCustomSaved && (
            <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 border border-emerald-200 text-emerald-800 whitespace-nowrap shrink-0">
              Personnalisé
            </span>
          )}
        </div>
      </div>

      {/* APERÇU LUMINEUX & ÉLÉGANT (CARTE + MESSAGE D'ACCOMPAGNEMENT) */}
      <div className="p-4 sm:p-5 bg-[#f4efe6] space-y-3">
        <div className="max-w-md mx-auto bg-white rounded-2xl border border-[#e4d8c4] shadow-sm overflow-hidden">
          {/* 1. Couverture au ratio exact OpenGraph 1200×630 (aucune découpe arbitraire) */}
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block relative w-full aspect-[1200/630] bg-[#1c140e] overflow-hidden group"
          >
            {usesSmartOg ? (
              <img
                src={thumbnail}
                alt={previewTitle}
                onError={() => setImgFallback(true)}
                className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
              />
            ) : (
              <>
                <img
                  src={thumbnail}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl brightness-50"
                />
                <div className="relative z-10 w-full h-full p-3 flex items-center justify-center">
                  <img
                    src={thumbnail}
                    alt={previewTitle}
                    className="max-h-full max-w-full rounded-xl object-contain shadow-xl ring-1 ring-[#d4af37]/60"
                  />
                </div>
              </>
            )}
            <span className="absolute top-2.5 right-2.5 z-20 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-[10px] font-bold text-[#f0d999]">
              {domain}
            </span>
          </a>

          {/* Bandeau titre / sous-titre sous l'image (comme la carte de lien WhatsApp, sans masquer le bas de la photo) */}
          <div className="px-3.5 py-2.5 bg-[#faf7f2] border-b border-[#ece1ce]">
            <p className="font-serif text-sm sm:text-base font-bold text-gray-950 leading-snug line-clamp-1">
              {previewTitle}
            </p>
            <p className="text-[11px] text-gray-500 truncate mt-0.5">{previewSubtitle}</p>
          </div>

          {/* 2. Corps du message d'accompagnement (lisible OU directement en édition) */}
          <div className="p-3.5 sm:p-4 space-y-2.5 bg-[#fffdf9]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8f6f33]">
                Message d&apos;accompagnement
              </span>
              {!isEditing ? (
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#faf7f2] border border-[#eadfca] hover:bg-[#f2e8d5] text-[#7a5e2b] text-[11px] font-bold cursor-pointer"
                >
                  <Edit3 size={11} /> Modifier
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetMessage}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 hover:text-gray-900 cursor-pointer"
                >
                  <RotateCcw size={11} /> Réinitialiser
                </button>
              )}
            </div>

            {isEditing ? (
              <div className="space-y-2.5">
                <textarea
                  rows={5}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Écrivez le message qui accompagnera votre lien sur WhatsApp ou SMS..."
                  className="w-full p-3 rounded-xl bg-white border border-[#c9a45e]/60 text-xs sm:text-sm text-gray-900 leading-relaxed outline-none focus:ring-2 focus:ring-[#b8924a]/35"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftText(activeMessageText);
                      setIsEditing(false);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-600 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={savingMsg}
                    onClick={handleSaveCustomMessage}
                    style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    {savingMsg ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                    Enregistrer le message
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs sm:text-[13px] text-gray-800 leading-relaxed whitespace-pre-wrap break-words">
                  {activeMessageText}
                </p>
                <div className="flex items-center justify-between pt-1 text-[10px] text-gray-400">
                  <span>{saveFeedback ? <strong className="text-emerald-700">{saveFeedback}</strong> : "Prêt à envoyer"}</span>
                  <span className="inline-flex items-center gap-1">
                    <span suppressHydrationWarning>
                      {new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <CheckCheck size={13} className="text-[#34B7F1]" />
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ACTIONS D'ENVOI : WHATSAPP · SMS · COPIER */}
      <div className="p-4 sm:p-5 bg-white space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 px-2 rounded-2xl bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
          >
            <MessageCircle size={16} />
            <span>WhatsApp</span>
          </a>

          <a
            href={`sms:?&body=${encodeURIComponent(activeMessageText)}`}
            style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
            className="w-full py-3 px-2 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
          >
            <MessageSquare size={15} />
            <span>SMS</span>
          </a>

          <button
            type="button"
            onClick={handleCopyFullMessage}
            className={`w-full py-3 px-2 rounded-2xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              copiedMessage
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white text-gray-800 border-gray-300 hover:bg-gray-50"
            }`}
          >
            {copiedMessage ? <Check size={15} /> : <Copy size={15} />}
            <span>{copiedMessage ? "Copié" : "Copier"}</span>
          </button>
        </div>

        <div className="pt-2.5 flex items-center justify-between gap-3 text-xs border-t border-gray-100">
          <button
            type="button"
            onClick={handleCopyLinkOnly}
            className="font-semibold text-[#8f6f33] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            {copiedLink ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
            <span>{copiedLink ? "Lien copié ✓" : "Copier uniquement le lien"}</span>
          </button>
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-gray-700 hover:underline inline-flex items-center gap-1"
          >
            <ExternalLink size={12} />
            <span>Ouvrir la carte</span>
          </a>
        </div>
      </div>
    </div>
  );
}
