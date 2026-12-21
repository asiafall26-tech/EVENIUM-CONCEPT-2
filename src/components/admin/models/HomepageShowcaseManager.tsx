"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Star,
  ArrowLeft,
  ArrowRight,
  X,
  Search,
  Check,
  Loader2,
  RotateCcw,
  ExternalLink,
  Sparkles,
  Plus,
} from "lucide-react";
import type { InvitationModel } from "@/data/mock/invitations";
import type { InvitationKind } from "@/lib/modelDefaults";
import { SHOWCASE_SIZE, resolveFeaturedShowcase } from "@/lib/showcase";
import { modelMatchesQuery } from "@/lib/modelSearch";

interface HomepageShowcaseManagerProps {
  allModels: InvitationModel[];
  initialPinnedIds: string[];
  onSave: (modelIds: string[]) => Promise<void>;
}

const KIND_LABELS: Record<string, string> = {
  animée: "Animée",
  carte: "Statique",
  voeu: "Vœu",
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

export default function HomepageShowcaseManager({
  allModels,
  initialPinnedIds,
  onSave,
}: HomepageShowcaseManagerProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialPinnedIds);
  const [searchQuery, setSearchQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"tous" | InvitationKind>("tous");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Ne synchronise depuis le serveur QUE lorsque la valeur distante change réellement,
  // sans jamais écraser une sélection en cours de modification par l'admin.
  const initialKey = initialPinnedIds.join("|");
  const prevInitialKeyRef = useRef<string>(initialKey);
  const dirtyRef = useRef<boolean>(false);

  const isDirty = useMemo(
    () => selectedIds.join("|") !== initialKey,
    [selectedIds, initialKey],
  );
  dirtyRef.current = isDirty;

  useEffect(() => {
    if (prevInitialKeyRef.current !== initialKey) {
      prevInitialKeyRef.current = initialKey;
      if (!dirtyRef.current) {
        setSelectedIds(initialPinnedIds);
      }
    }
  }, [initialKey, initialPinnedIds]);

  const byId = useMemo(() => {
    const map = new Map<string, InvitationModel>();
    for (const m of allModels) map.set(m.id, m);
    return map;
  }, [allModels]);

  // Aperçu exact des 4 modèles tels qu'ils s'afficheront sur l'accueil
  const effectiveTop4 = useMemo(
    () => resolveFeaturedShowcase(allModels, selectedIds, SHOWCASE_SIZE),
    [allModels, selectedIds],
  );

  const handleToggleModel = (modelId: string) => {
    setFeedback(null);
    setSelectedIds((prev) => {
      if (prev.includes(modelId)) {
        return prev.filter((id) => id !== modelId);
      }
      if (prev.length >= SHOWCASE_SIZE) {
        setFeedback({
          ok: false,
          text: `4 modèles sont déjà sélectionnés. Retirez-en un pour ajouter celui-ci.`,
        });
        return prev;
      }
      return [...prev, modelId];
    });
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    setFeedback(null);
    setSelectedIds((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleRemoveSlot = (index: number) => {
    setFeedback(null);
    setSelectedIds((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSave(selectedIds);
      setFeedback({
        ok: true,
        text:
          selectedIds.length === 0
            ? "Ordre automatique rétabli sur la page d'accueil."
            : `Classement enregistré ! Vos ${selectedIds.length} modèle${selectedIds.length > 1 ? "s" : ""} sont maintenant en tête de la section « Nos modèles ».`,
      });
    } catch (e) {
      setFeedback({
        ok: false,
        text: e instanceof Error ? e.message : "Impossible d'enregistrer le classement.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetAuto = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      setSelectedIds([]);
      await onSave([]);
      setFeedback({ ok: true, text: "Classement réinitialisé en mode automatique." });
    } catch (e) {
      setFeedback({
        ok: false,
        text: e instanceof Error ? e.message : "Erreur lors de la réinitialisation.",
      });
    } finally {
      setSaving(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    return allModels.filter((m) => {
      if (kindFilter !== "tous" && m.type !== kindFilter) return false;
      if (searchQuery.trim()) {
        return modelMatchesQuery(searchQuery, {
          id: m.id,
          name: m.name,
          events: m.events || [String(m.category || "")],
          kind: m.type,
        });
      }
      return true;
    });
  }, [allModels, kindFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* 1. EN-TÊTE & APERÇU DU TOP 4 SUR L'ACCUEIL */}
      <section className="rounded-3xl bg-white border border-[#e6d7bd] shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#f0e6d6] bg-gradient-to-r from-[#fbf7f0] via-white to-[#fbf7f0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#8f6f33] flex items-center gap-1.5">
              <Star size={13} className="fill-[#b8924a] text-[#b8924a]" />
              Vitrine Accueil · Section « Collection · Nos modèles »
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl text-gray-950 mt-1">
              Classement de vos 4 meilleurs modèles
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-2xl">
              Désignez exactement les 4 créations affichées sur la page d&apos;accueil et ajustez leur ordre d&apos;apparition de N°1 à N°4.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 text-xs font-bold hover:border-[#b8924a]/60 transition-colors"
            >
              <span>Voir l&apos;accueil</span>
              <ExternalLink size={13} className="text-[#b8924a]" />
            </Link>
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={handleResetAuto}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-gray-600 text-xs font-bold hover:text-gray-900 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Ordre auto</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving || !isDirty}
              onClick={handleSave}
              style={{
                backgroundColor: isDirty ? "#1c140e" : undefined,
                color: isDirty ? "#f0d999" : undefined,
              }}
              className={`inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                isDirty
                  ? "shadow-md hover:opacity-95"
                  : "bg-gray-100 text-gray-400 cursor-not-allowed"
              }`}
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />}
              <span>{saving ? "Enregistrement…" : "Publier le Top 4"}</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mx-5 sm:mx-6 mt-4 px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold border flex items-center gap-2 ${
              feedback.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-amber-50 border-amber-200 text-amber-900"
            }`}
          >
            {feedback.ok ? <Sparkles size={15} className="shrink-0" /> : <Star size={15} className="shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* LES 4 EMPLACEMENTS NUMÉROTÉS (#1 À #4) */}
        <div className="p-5 sm:p-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {[0, 1, 2, 3].map((slotIdx) => {
              const pinnedId = selectedIds[slotIdx];
              const pinnedModel = pinnedId ? byId.get(pinnedId) : undefined;
              const fallbackModel = !pinnedModel ? effectiveTop4[slotIdx] : undefined;

              return (
                <div
                  key={slotIdx}
                  className={`rounded-2xl border overflow-hidden flex flex-col transition-all ${
                    pinnedModel
                      ? "bg-white border-[#c9a45e] shadow-md ring-1 ring-[#c9a45e]/30"
                      : "bg-[#faf7f2]/70 border-dashed border-[#d9c08c]"
                  }`}
                >
                  {/* Barre de position */}
                  <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-[#f0e6d6] bg-[#fbf7f0]">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#8f6f33]">
                      <span className="w-5 h-5 rounded-full bg-[#1c140e] text-[#f0d999] text-[10px] font-bold flex items-center justify-center">
                        {slotIdx + 1}
                      </span>
                      Position {slotIdx + 1}
                    </span>

                    {pinnedModel ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(slotIdx)}
                        title="Retirer de la vitrine"
                        className="p-1 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold text-gray-400">Auto</span>
                    )}
                  </div>

                  {/* Aperçu image */}
                  {pinnedModel ? (
                    <>
                      <div className="relative aspect-[3/4] w-full bg-[#1c140e] overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={pinnedModel.thumbnail}
                          alt={pinnedModel.name}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-sm text-[10px] font-bold text-[#f0d999]">
                          {KIND_LABELS[pinnedModel.type] || pinnedModel.type}
                          {typeof pinnedModel.priceFcfa === "number" ? ` · ${pinnedModel.priceFcfa.toLocaleString("fr-FR")} F` : ""}
                        </span>
                      </div>
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8f6f33] truncate">
                            {pinnedModel.category}
                          </p>
                          <p className="font-serif text-sm font-bold text-gray-950 line-clamp-2 leading-snug mt-0.5">
                            {pinnedModel.name}
                          </p>
                        </div>

                        {/* Boutons Monter / Descendre */}
                        <div className="flex items-center gap-1.5 pt-2 border-t border-gray-100">
                          <button
                            type="button"
                            disabled={slotIdx === 0}
                            onClick={() => handleMove(slotIdx, -1)}
                            title="Déplacer vers la gauche (plus haut)"
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-gray-200 bg-gray-50 hover:bg-[#fbf7f0] hover:border-[#b8924a] text-[11px] font-bold text-gray-700 disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowLeft size={12} />
                            <span>Avancer</span>
                          </button>
                          <button
                            type="button"
                            disabled={slotIdx >= selectedIds.length - 1}
                            onClick={() => handleMove(slotIdx, 1)}
                            title="Déplacer vers la droite (plus bas)"
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-gray-200 bg-gray-50 hover:bg-[#fbf7f0] hover:border-[#b8924a] text-[11px] font-bold text-gray-700 disabled:opacity-35 cursor-pointer"
                          >
                            <span>Reculer</span>
                            <ArrowRight size={12} />
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex flex-col">
                      {fallbackModel ? (
                        <div className="relative aspect-[3/4] w-full bg-gray-100 overflow-hidden opacity-60">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={fallbackModel.thumbnail}
                            alt={fallbackModel.name}
                            className="w-full h-full object-cover grayscale-[35%]"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex flex-col justify-end p-2.5">
                            <span className="text-[10px] uppercase tracking-wider font-bold text-[#f0d999]">
                              Complément auto
                            </span>
                            <p className="text-xs font-semibold text-white line-clamp-1">
                              {fallbackModel.name}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="aspect-[3/4] flex flex-col items-center justify-center text-center p-4 text-gray-400">
                          <Plus size={22} className="mb-1 text-[#b8924a]" />
                          <span className="text-xs font-medium">Emplacement libre</span>
                        </div>
                      )}
                      <div className="p-2.5 text-center text-[11px] text-gray-500">
                        Cliquez sur un modèle ci-dessous pour le fixer ici
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. CATALOGUE DES MODÈLES PUBLIÉS POUR SÉLECTIONNER LE TOP 4 */}
      <section className="rounded-3xl bg-white border border-gray-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-xl sm:text-2xl text-gray-950">
              Choisir parmi les modèles publiés ({allModels.length})
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Cliquez sur un modèle pour l&apos;ajouter ou le retirer du Top 4 ({selectedIds.length}/4 sélectionnés).
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un modèle…"
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35 focus:border-[#b8924a]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Filtres par format/service */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {KIND_FILTERS.map((f) => {
            const active = kindFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "bg-[#1c140e] text-[#f0d999] border-[#1c140e]"
                    : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Grille de sélection */}
        {filteredCatalog.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-500">
            Aucun modèle publié ne correspond à votre recherche.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredCatalog.map((m) => {
              const rankIdx = selectedIds.indexOf(m.id);
              const isSelected = rankIdx >= 0;

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleToggleModel(m.id)}
                  className={`group text-left rounded-2xl border overflow-hidden transition-all cursor-pointer flex flex-col ${
                    isSelected
                      ? "border-[#b8924a] ring-2 ring-[#b8924a] bg-[#fbf7f0] shadow-md"
                      : "border-gray-200 bg-white hover:border-[#b8924a]/60 hover:shadow-sm"
                  }`}
                >
                  <div className="relative aspect-[3/4] w-full bg-gray-100 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={m.thumbnail}
                      alt={m.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    {isSelected ? (
                      <span className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-[#1c140e] text-[#f0d999] text-[11px] font-extrabold shadow-md flex items-center gap-1">
                        <Star size={11} className="fill-[#f0d999]" /> N°{rankIdx + 1}
                      </span>
                    ) : (
                      <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/90 text-gray-700 border border-gray-200 flex items-center justify-center opacity-85 group-hover:opacity-100 group-hover:bg-[#1c140e] group-hover:text-[#f0d999] group-hover:border-[#1c140e] transition-colors">
                        <Plus size={14} />
                      </span>
                    )}
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-bold text-white">
                      {KIND_LABELS[m.type] || m.type}
                      {typeof m.priceFcfa === "number" ? ` · ${m.priceFcfa.toLocaleString("fr-FR")} F` : ""}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-0.5">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-[#8f6f33] truncate">
                      {m.category}
                    </p>
                    <p className="font-serif text-xs sm:text-sm font-bold text-gray-900 line-clamp-2 leading-snug">
                      {m.name}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
      {/* Barre flottante d'enregistrement dès qu'une modification n'est pas encore publiée */}
      {isDirty && (
        <div className="sticky bottom-4 z-30 mx-auto max-w-2xl rounded-2xl bg-[#1c140e] text-[#fbf3e4] border border-[#c9a45e]/50 shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-semibold">
            <span className="text-[#f0d999] font-bold">{selectedIds.length}/4</span> sélectionné{selectedIds.length > 1 ? "s" : ""} · Modifications non publiées
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setSelectedIds(initialPinnedIds);
                setFeedback(null);
              }}
              className="px-3 py-1.5 rounded-xl border border-white/20 text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#c9a04e] via-[#f3dfaa] to-[#d4af57] text-[#170f09] text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={14} />}
              <span>{saving ? "Enregistrement…" : "Enregistrer & Publier"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
