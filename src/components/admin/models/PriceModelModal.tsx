"use client";

import { useState } from "react";
import { Banknote, Check, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import type { InvitationKind } from "@/lib/modelDefaults";
import { MAX_MODEL_PRICE_FCFA, MIN_MODEL_PRICE_FCFA } from "@/lib/modelPricing";
import { modelPriceFcfa } from "@/lib/payments/pricing";

const PRESETS_BY_KIND: Record<InvitationKind, number[]> = {
  "animée": [10000, 12000, 14000, 18000, 20000, 25000, 30000],
  carte: [1500, 2000, 3000, 5000, 7500, 10000],
  voeu: [1000, 1500, 2000, 2500, 3000, 5000],
  mot_doux: [1000, 1500, 2000, 2500, 3000, 5000],
  couple: [3000, 5000, 7500, 10000, 15000],
};

const KIND_LABEL: Record<InvitationKind, string> = {
  "animée": "Invitation animée",
  carte: "Carte statique",
  voeu: "Vœux & Célébrations",
  mot_doux: "Mot doux",
  couple: "Espace Couple",
};

interface PriceModelModalProps {
  modelName: string;
  modelImage?: string | null;
  kind: InvitationKind;
  /** Tarif personnalisé actuel, ou null si le modèle utilise le barème par défaut */
  currentCustomPrice: number | null;
  onClose: () => void;
  /** `null` = revenir au tarif par défaut du format */
  onSave: (priceFcfa: number | null) => Promise<void>;
}

export default function PriceModelModal({
  modelName,
  modelImage,
  kind,
  currentCustomPrice,
  onClose,
  onSave,
}: PriceModelModalProps) {
  const defaultPrice = modelPriceFcfa(kind);
  const [value, setValue] = useState<string>(String(currentCustomPrice ?? defaultPrice));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presets = PRESETS_BY_KIND[kind] ?? PRESETS_BY_KIND["animée"];
  const numericValue = Number(value.replace(/\s+/g, ""));
  const isValidNumber =
    value.trim() !== "" &&
    Number.isFinite(numericValue) &&
    Math.round(numericValue) >= MIN_MODEL_PRICE_FCFA &&
    Math.round(numericValue) <= MAX_MODEL_PRICE_FCFA;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidNumber) {
      setError(
        `Indiquez un montant entre ${MIN_MODEL_PRICE_FCFA.toLocaleString("fr-FR")} et ${MAX_MODEL_PRICE_FCFA.toLocaleString("fr-FR")} FCFA.`,
      );
      return;
    }
    const rounded = Math.round(numericValue);
    setSaving(true);
    setError(null);
    try {
      // Si identique au barème par défaut, on retire le tarif personnalisé pour garder la base propre
      await onSave(rounded === defaultPrice ? null : rounded);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer le tarif.");
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de réinitialiser le tarif.");
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={`Tarif · ${modelName}`} maxWidth="lg">
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Aperçu du modèle */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#fbf7f0] border border-[#e6d7bd]">
          {modelImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={modelImage}
              alt={modelName}
              className="w-12 h-16 rounded-xl object-cover border border-[#d9c08c] shrink-0 bg-gray-900"
            />
          ) : (
            <div className="w-12 h-16 rounded-xl bg-[#2b2118] flex items-center justify-center text-[#f0d999] shrink-0">
              <Banknote size={20} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8f6f33]">
              {KIND_LABEL[kind] ?? kind}
            </p>
            <p className="font-serif text-lg font-bold text-gray-950 truncate">{modelName}</p>
            <p className="text-xs text-gray-600 mt-0.5">
              Barème par défaut :{" "}
              <strong className="text-gray-900">{defaultPrice.toLocaleString("fr-FR")} FCFA</strong>
              {currentCustomPrice !== null && (
                <span className="ml-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#8f6f33] bg-amber-100/80 px-2 py-0.5 rounded-full">
                  <Sparkles size={10} /> Personnalisé : {currentCustomPrice.toLocaleString("fr-FR")} F
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Saisie du prix */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-2">
            Tarif de vente de ce modèle (FCFA)
          </label>
          <div className="relative">
            <input
              type="number"
              min={MIN_MODEL_PRICE_FCFA}
              max={MAX_MODEL_PRICE_FCFA}
              step={100}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              placeholder={String(defaultPrice)}
              className="w-full pr-20 pl-4 py-3.5 rounded-2xl border-2 border-gray-200 focus:border-[#b8924a] focus:ring-2 focus:ring-[#b8924a]/20 outline-none text-2xl font-serif font-bold text-gray-950 tabular-nums"
              autoFocus
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-extrabold uppercase tracking-wider text-[#8f6f33]">
              FCFA
            </span>
          </div>
          <p className="text-[11px] text-gray-500 mt-1.5">
            Ce tarif est appliqué immédiatement sur la vitrine, la collection, le studio de création et le paiement sécurisé.
          </p>
        </div>

        {/* Montants rapides */}
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">
            Suggestions rapides
          </p>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => {
              const active = isValidNumber && Math.round(numericValue) === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setValue(String(p));
                    setError(null);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                    active
                      ? "bg-[#2b2118] text-[#f5dfaa] border-[#2b2118] shadow-xs"
                      : "bg-white border-gray-200 text-gray-700 hover:border-[#b8924a] hover:bg-[#fbf7f0]"
                  }`}
                >
                  {p.toLocaleString("fr-FR")} F
                  {p === defaultPrice && (
                    <span className={`ml-1 text-[10px] font-normal ${active ? "text-[#f5dfaa]/80" : "text-gray-400"}`}>
                      (défaut)
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}

        {/* Boutons d'action */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
          {currentCustomPrice !== null ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Tarif par défaut ({defaultPrice.toLocaleString("fr-FR")} F)</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving || !isValidNumber}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2b2118] text-[#f5dfaa] text-xs font-bold hover:bg-black disabled:opacity-50 cursor-pointer shadow-sm"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              <span>Enregistrer le tarif</span>
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
