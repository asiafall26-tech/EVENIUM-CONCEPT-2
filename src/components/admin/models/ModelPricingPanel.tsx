"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Check,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import type { InvitationKind } from "@/lib/modelDefaults";
import {
  MAX_MODEL_PRICE_FCFA,
  MIN_MODEL_PRICE_FCFA,
  getCustomModelPrice,
  normalizeModelPriceKey,
  resolveModelPrice,
  summarizeKindPricing,
  type ModelPriceMap,
} from "@/lib/modelPricing";
import { modelPriceFcfa } from "@/lib/payments/pricing";
import { modelMatchesQuery } from "@/lib/modelSearch";

export interface PricingModelItem {
  source: "custom" | "site";
  /** Identifiant canonique du modèle (`invit-7`, `custom:<slug>`) */
  id: string;
  name: string;
  cover: string | null;
  kind: InvitationKind;
  events: string[];
  hidden: boolean;
}

interface ModelPricingPanelProps {
  items: PricingModelItem[];
  prices: ModelPriceMap;
  onSaveBulk: (updates: Record<string, number | null>) => Promise<void>;
}

const KIND_LABELS: Record<InvitationKind, string> = {
  "animée": "Animée",
  carte: "Statique",
  voeu: "Vœux",
  mot_doux: "Mot doux",
  couple: "Couple",
};

const KIND_FILTERS: { id: "tous" | InvitationKind; label: string }[] = [
  { id: "tous", label: "Tous" },
  { id: "animée", label: "Animées" },
  { id: "carte", label: "Statiques" },
  { id: "voeu", label: "Vœux" },
  { id: "mot_doux", label: "Mots doux" },
  { id: "couple", label: "Couple" },
];

const QUICK_PRESETS: Record<InvitationKind, number[]> = {
  "animée": [10000, 14000, 18000, 20000, 25000],
  carte: [2000, 3000, 5000, 7500],
  voeu: [1500, 2000, 3000, 5000],
  mot_doux: [1500, 2000, 3000, 5000],
  couple: [5000, 7500, 10000, 15000],
};

type StateFilter = "tous" | "custom" | "default" | "dirty";

/**
 * Gestion centralisée du pricing de chaque modèle dans le dashboard Admin :
 * édition rapide par modèle, actions groupées sur sélection filtrée et publication atomique.
 */
export default function ModelPricingPanel({
  items,
  prices,
  onSaveBulk,
}: ModelPricingPanelProps) {
  /** Brouillons saisis : valeur chaîne saisie par l'admin (clé = item.id) */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"tous" | InvitationKind>("tous");
  const [stateFilter, setStateFilter] = useState<StateFilter>("tous");
  const [withHidden, setWithHidden] = useState(false);
  const [bulkPriceInput, setBulkPriceInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const keyOf = (it: PricingModelItem) => normalizeModelPriceKey(it.id);

  /** Prix actuellement enregistré en base pour un modèle (null si tarif par défaut du format) */
  const savedCustomOf = (it: PricingModelItem): number | null => getCustomModelPrice(prices, it.id);

  /** Prix effectif enregistré en base (personnalisé ou défaut) */
  const savedEffectiveOf = (it: PricingModelItem): number => resolveModelPrice(it.id, it.kind, prices);

  /** Valeur affichée dans le champ texte */
  const inputValueOf = (it: PricingModelItem): string => {
    const k = keyOf(it);
    if (drafts[k] !== undefined) return drafts[k];
    return String(savedEffectiveOf(it));
  };

  /** Parse le brouillon d'un item : retourne { valid, targetCustom: number | null, effective: number } */
  const parseItemDraft = (it: PricingModelItem) => {
    const raw = inputValueOf(it).trim();
    const def = modelPriceFcfa(it.kind);
    if (!raw) {
      return { valid: true, targetCustom: null as number | null, effective: def, error: null as string | null };
    }
    const n = Number(raw.replace(/\s+/g, ""));
    if (!Number.isFinite(n)) {
      return { valid: false, targetCustom: null, effective: def, error: "Montant invalide" };
    }
    const rounded = Math.round(n);
    if (rounded < MIN_MODEL_PRICE_FCFA || rounded > MAX_MODEL_PRICE_FCFA) {
      return {
        valid: false,
        targetCustom: rounded,
        effective: rounded,
        error: `Entre ${MIN_MODEL_PRICE_FCFA.toLocaleString("fr-FR")} et ${MAX_MODEL_PRICE_FCFA.toLocaleString("fr-FR")} F`,
      };
    }
    return {
      valid: true,
      targetCustom: rounded === def ? null : rounded,
      effective: rounded,
      error: null,
    };
  };

  const isDirtyItem = (it: PricingModelItem): boolean => {
    const k = keyOf(it);
    if (drafts[k] === undefined) return false;
    const parsed = parseItemDraft(it);
    if (!parsed.valid) return true;
    const savedCustom = savedCustomOf(it);
    return parsed.targetCustom !== savedCustom;
  };

  const setDraft = (it: PricingModelItem, val: string) => {
    const k = keyOf(it);
    setDrafts((prev) => ({ ...prev, [k]: val }));
    setErrorMsg(null);
  };

  const clearDraft = (it: PricingModelItem) => {
    const k = keyOf(it);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
  };

  const pool = useMemo(
    () => items.filter((it) => withHidden || !it.hidden),
    [items, withHidden],
  );

  const customCount = useMemo(
    () => pool.filter((it) => savedCustomOf(it) !== null).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pool, prices],
  );

  const dirtyItems = useMemo(
    () => items.filter((it) => isDirtyItem(it)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, drafts, prices],
  );

  const invalidDirty = useMemo(
    () => dirtyItems.filter((it) => !parseItemDraft(it).valid),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dirtyItems, drafts],
  );

  const shown = useMemo(() => {
    return pool.filter((it) => {
      if (kindFilter !== "tous" && it.kind !== kindFilter) return false;
      const hasCustom = savedCustomOf(it) !== null;
      if (stateFilter === "custom" && !hasCustom) return false;
      if (stateFilter === "default" && hasCustom) return false;
      if (stateFilter === "dirty" && !isDirtyItem(it)) return false;

      if (query.trim()) {
        const q = query.trim();
        const priceStr = String(savedEffectiveOf(it));
        if (priceStr.includes(q.replace(/\s+/g, ""))) return true;
        return modelMatchesQuery(q, {
          id: it.id,
          name: it.name,
          events: it.events,
          kind: it.kind,
        });
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, kindFilter, stateFilter, query, prices, drafts]);

  /** Résumés par format (en tenant compte des tarifs actuels) */
  const formatSummaries = useMemo(() => {
    const kinds: InvitationKind[] = ["animée", "carte", "voeu", "mot_doux", "couple"];
    return kinds.map((k) => {
      const subset = pool.filter((it) => it.kind === k);
      const summary = summarizeKindPricing(subset, k, prices);
      const customizedInKind = subset.filter((it) => savedCustomOf(it) !== null).length;
      return {
        kind: k,
        label: KIND_LABELS[k],
        count: subset.length,
        customized: customizedInKind,
        summary,
        defaultPrice: modelPriceFcfa(k),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, prices]);

  /** Applique un tarif à tous les modèles actuellement affichés (en brouillon avant validation) */
  const applyBulkToShown = () => {
    const num = Number(bulkPriceInput.replace(/\s+/g, ""));
    if (!Number.isFinite(num) || Math.round(num) < MIN_MODEL_PRICE_FCFA || Math.round(num) > MAX_MODEL_PRICE_FCFA) {
      setErrorMsg(
        `Saisissez un montant valide entre ${MIN_MODEL_PRICE_FCFA.toLocaleString("fr-FR")} et ${MAX_MODEL_PRICE_FCFA.toLocaleString("fr-FR")} FCFA avant d'appliquer.`,
      );
      return;
    }
    const rounded = String(Math.round(num));
    setDrafts((prev) => {
      const next = { ...prev };
      for (const it of shown) {
        next[keyOf(it)] = rounded;
      }
      return next;
    });
    setErrorMsg(null);
  };

  /** Remet tous les modèles affichés au barème par défaut (en brouillon avant validation) */
  const resetShownToDefault = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const it of shown) {
        next[keyOf(it)] = String(modelPriceFcfa(it.kind));
      }
      return next;
    });
    setErrorMsg(null);
  };

  const handleSaveAll = async () => {
    if (!dirtyItems.length || invalidDirty.length) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const updates: Record<string, number | null> = {};
      for (const it of dirtyItems) {
        const parsed = parseItemDraft(it);
        updates[keyOf(it)] = parsed.targetCustom;
      }
      await onSaveBulk(updates);
      setDrafts({});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'enregistrer les tarifs.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-24">
      {/* 1. EN-TÊTE & RÉSUMÉ PAR FORMAT */}
      <div className="bg-white rounded-3xl border border-[#e6d7bd] shadow-sm p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#fbf7f0] border border-[#b8924a]/30 flex items-center justify-center shrink-0">
              <Banknote size={20} className="text-[#b8924a]" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#8f6f33]">
                Tarification dynamique par modèle
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl text-gray-950 leading-tight mt-0.5">
                Gérer le pricing de chaque modèle
              </h2>
              <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-2xl">
                Fixez un tarif sur mesure en FCFA pour chaque création (modèles premium, offres spéciales, cartes…). Chaque changement se répercute immédiatement sur la vitrine, la collection, le studio et le paiement.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#fbf7f0] border border-[#d9c08c] text-xs font-bold text-[#6f5527]">
              <Sparkles size={13} className="text-[#b8924a]" />
              {customCount} tarif{customCount > 1 ? "s" : ""} personnalisé{customCount > 1 ? "s" : ""} / {pool.length}
            </span>
          </div>
        </div>

        {/* Cartes de synthèse par format */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {formatSummaries.map((f) => {
            const active = kindFilter === f.kind;
            return (
              <button
                key={f.kind}
                type="button"
                onClick={() => setKindFilter(active ? "tous" : f.kind)}
                className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                  active
                    ? "bg-[#1c140e] text-[#fbf3e4] border-[#1c140e] shadow-md"
                    : "bg-[#faf7f2] border-[#eadfcb] hover:border-[#b8924a] text-gray-900"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${active ? "text-[#f0d999]" : "text-[#8f6f33]"}`}>
                    {f.label}
                  </span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${active ? "bg-white/15 text-white" : "bg-white text-gray-600 border border-gray-200"}`}>
                    {f.count}
                  </span>
                </div>
                <p className="font-serif text-lg font-bold mt-1.5 tabular-nums">
                  {f.summary.uniform
                    ? `${f.summary.min.toLocaleString("fr-FR")} F`
                    : `${f.summary.min.toLocaleString("fr-FR")} – ${f.summary.max.toLocaleString("fr-FR")} F`}
                </p>
                <p className={`text-[10px] mt-0.5 ${active ? "text-white/70" : "text-gray-500"}`}>
                  {f.customized > 0
                    ? `${f.customized} personnalisé${f.customized > 1 ? "s" : ""}`
                    : `Défaut : ${f.defaultPrice.toLocaleString("fr-FR")} F`}
                </p>
              </button>
            );
          })}
        </div>

        {/* Barre de recherche & filtres */}
        <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center pt-3 border-t border-gray-100">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher par nom, événement ou montant (ex: mariage, 14000, baptême)…"
              className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30 focus:border-[#b8924a]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                aria-label="Effacer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {([
              ["tous", `Tous (${pool.length})`],
              ["custom", `Personnalisés (${customCount})`],
              ["default", `Par défaut (${pool.length - customCount})`],
              ["dirty", `Modifiés (${dirtyItems.length})`],
            ] as [StateFilter, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStateFilter(id)}
                className={`shrink-0 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  stateFilter === id
                    ? "bg-[#2b2118] text-[#f5eee1] border-[#2b2118]"
                    : "border-gray-200 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-gray-600 shrink-0 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={withHidden}
              onChange={(e) => setWithHidden(e.target.checked)}
              className="accent-[#b8924a]"
            />
            Inclure retirés
          </label>
        </div>

        {/* Filtres formats + Action groupée */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-gray-100">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {KIND_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  kindFilter === f.id
                    ? "bg-[#b8924a] text-white border-[#b8924a]"
                    : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Outil d'application groupée sur les modèles affichés */}
          <div className="flex flex-wrap items-center gap-2 bg-[#fbf7f0] border border-[#e6d7bd] rounded-2xl px-3 py-2">
            <span className="text-[11px] font-bold text-[#6f5527] flex items-center gap-1">
              <Wand2 size={12} className="text-[#b8924a]" />
              Lot ({shown.length}) :
            </span>
            <input
              type="number"
              min={MIN_MODEL_PRICE_FCFA}
              max={MAX_MODEL_PRICE_FCFA}
              step={100}
              value={bulkPriceInput}
              onChange={(e) => setBulkPriceInput(e.target.value)}
              placeholder="Ex: 15000"
              className="w-28 px-2.5 py-1.5 rounded-lg border border-[#d9c08c] bg-white text-xs font-bold text-gray-900 tabular-nums focus:outline-none focus:border-[#b8924a]"
            />
            <button
              type="button"
              disabled={!shown.length || !bulkPriceInput.trim()}
              onClick={applyBulkToShown}
              className="px-3 py-1.5 rounded-lg bg-[#2b2118] text-[#f5dfaa] text-xs font-bold hover:bg-black disabled:opacity-40 cursor-pointer"
            >
              Appliquer
            </button>
            <button
              type="button"
              disabled={!shown.length}
              onClick={resetShownToDefault}
              title="Remettre tous les modèles affichés au tarif par défaut de leur format"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d9c08c] bg-white text-[#6f5527] text-xs font-semibold hover:bg-[#f5ede0] disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw size={12} /> Défaut
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* 2. LISTE DES MODÈLES AVEC TARIF ÉDITABLE */}
      {shown.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
          Aucun modèle pour ce filtre.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {shown.map((it) => {
            const defPrice = modelPriceFcfa(it.kind);
            const savedCustom = savedCustomOf(it);
            const rawVal = inputValueOf(it);
            const parsed = parseItemDraft(it);
            const dirty = isDirtyItem(it);
            const isCustomized = parsed.valid ? parsed.targetCustom !== null : savedCustom !== null;
            const presets = QUICK_PRESETS[it.kind] ?? QUICK_PRESETS["animée"];

            return (
              <div
                key={keyOf(it)}
                className={`rounded-2xl border bg-white p-3.5 sm:p-4 flex gap-3.5 transition-all ${
                  !parsed.valid
                    ? "border-red-300 bg-red-50/30"
                    : dirty
                      ? "border-[#b8924a] shadow-md ring-1 ring-[#b8924a]/25"
                      : isCustomized
                        ? "border-[#d9c08c] bg-[#fffdf9]"
                        : "border-gray-100 shadow-2xs"
                }`}
              >
                {/* Couverture */}
                <div className="relative w-16 h-22 rounded-xl overflow-hidden bg-gray-900 shrink-0 border border-gray-200">
                  {it.cover && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={it.cover}
                      alt={it.name}
                      className={`absolute inset-0 w-full h-full object-cover ${it.hidden ? "grayscale opacity-70" : ""}`}
                      loading="lazy"
                    />
                  )}
                </div>

                {/* Infos + Champ tarif */}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold uppercase tracking-wider">
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                          {KIND_LABELS[it.kind] ?? it.kind}
                        </span>
                        {it.events.slice(0, 2).map((e) => (
                          <span key={e} className="px-1.5 py-0.5 rounded-full bg-[#fbf7f0] text-[#8f6f33] normal-case tracking-normal">
                            {e}
                          </span>
                        ))}
                        {it.hidden && (
                          <span className="px-1.5 py-0.5 rounded-full bg-gray-900 text-white normal-case tracking-normal">
                            Retiré
                          </span>
                        )}
                      </div>
                      <h3 className="font-serif text-base font-bold text-gray-950 truncate mt-1">
                        {it.name}
                      </h3>
                    </div>

                    {isCustomized ? (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                        <Sparkles size={10} /> Personnalisé
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
                        Défaut
                      </span>
                    )}
                  </div>

                  {/* Champ de saisie prix */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 max-w-[200px]">
                      <input
                        type="number"
                        min={MIN_MODEL_PRICE_FCFA}
                        max={MAX_MODEL_PRICE_FCFA}
                        step={100}
                        value={rawVal}
                        onChange={(e) => setDraft(it, e.target.value)}
                        aria-label={`Tarif de ${it.name}`}
                        className={`w-full pl-3 pr-14 py-2 rounded-xl border text-sm font-bold text-gray-950 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30 ${
                          !parsed.valid
                            ? "border-red-400 bg-white"
                            : dirty
                              ? "border-[#b8924a] bg-[#fffdf9]"
                              : "border-gray-200 bg-gray-50 focus:bg-white"
                        }`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-extrabold text-[#8f6f33] pointer-events-none">
                        FCFA
                      </span>
                    </div>

                    {(savedCustom !== null || (parsed.valid && parsed.targetCustom !== null)) && (
                      <button
                        type="button"
                        onClick={() => setDraft(it, String(defPrice))}
                        title={`Revenir au tarif par défaut (${defPrice.toLocaleString("fr-FR")} F)`}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-gray-200 text-[11px] font-semibold text-gray-600 hover:bg-gray-50 hover:text-gray-900 cursor-pointer shrink-0"
                      >
                        <RotateCcw size={12} />
                        <span className="hidden sm:inline">{defPrice.toLocaleString("fr-FR")} F</span>
                      </button>
                    )}

                    {dirty && (
                      <button
                        type="button"
                        onClick={() => clearDraft(it)}
                        title="Annuler la modification"
                        className="p-2 rounded-xl text-gray-400 hover:text-gray-800 hover:bg-gray-100 cursor-pointer shrink-0"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {!parsed.valid && parsed.error && (
                    <p className="text-[11px] font-semibold text-red-600 flex items-center gap-1">
                      <AlertTriangle size={12} /> {parsed.error}
                    </p>
                  )}

                  {dirty && parsed.valid && (
                    <p className="text-[11px] text-[#8f6f33] font-medium">
                      Actuel : {savedEffectiveOf(it).toLocaleString("fr-FR")} F → Nouveau :{" "}
                      <strong>{parsed.effective.toLocaleString("fr-FR")} F</strong>
                    </p>
                  )}

                  {/* Presets rapides */}
                  <div className="flex flex-wrap gap-1">
                    {presets.map((p) => {
                      const active = parsed.valid && parsed.effective === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setDraft(it, String(p))}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer tabular-nums ${
                            active
                              ? "bg-[#2b2118] text-[#f5dfaa] border-[#2b2118]"
                              : "border-[#e6d7bd] bg-[#fbf7f0] text-[#6f5527] hover:bg-[#f2e6cf]"
                          }`}
                        >
                          {p.toLocaleString("fr-FR")} F
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. BARRE FLOTTANTE D'ENREGISTREMENT */}
      {dirtyItems.length > 0 && (
        <div className="sticky bottom-4 z-30 mx-auto max-w-2xl rounded-2xl bg-[#1c140e] text-[#fbf3e4] border border-[#c9a45e]/50 shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-semibold">
            <span className="text-[#f0d999] font-bold">{dirtyItems.length}</span> tarif
            {dirtyItems.length > 1 ? "s" : ""} modifié{dirtyItems.length > 1 ? "s" : ""}
            {invalidDirty.length > 0 && (
              <span className="ml-2 text-rose-300 font-bold">
                · {invalidDirty.length} montant{invalidDirty.length > 1 ? "s" : ""} invalide{invalidDirty.length > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setDrafts({});
                setErrorMsg(null);
              }}
              className="px-3 py-1.5 rounded-xl border border-white/20 text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
            >
              Annuler tout
            </button>
            <button
              type="button"
              disabled={saving || invalidDirty.length > 0}
              onClick={handleSaveAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#c9a04e] via-[#f3dfaa] to-[#d4af57] text-[#170f09] text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              <span>{saving ? "Publication…" : `Enregistrer & Publier (${dirtyItems.length})`}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
