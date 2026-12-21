"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { Banknote, Brush, CheckCircle2, Loader2, RotateCcw, Tag, ExternalLink, Search, X, VolumeX, Type, Star } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import {
  classificationOf,
  fetchModelDefaults,
  invalidateModelDefaultsCache,
  modelCoverOf,
  modelNameOf,
  type InvitationKind,
  isModelDeleted,
  type ModelDefaultRow,
} from "@/lib/modelDefaults";
import {
  BUILTIN_CUSTOM_MODELS,
  customModelId,
  fetchCustomModels,
  invalidateCustomModelsCache,
  type CustomModelRow,
} from "@/lib/customModels";
import {
  fetchModelPrices,
  getCustomModelPrice,
  invalidateModelPricesCache,
  resolveModelPrice,
  summarizeKindPricing,
  type ModelPriceMap,
} from "@/lib/modelPricing";
import { broadcastChange, subscribeToSync } from "@/lib/syncService";
import {
  saveModelDraftAction,
  publishModelAction,
  saveModelNameAction,
  saveModelClassificationAction,
  saveModelCoverAction,
  setModelHiddenAction,
  setModelDeletedAction,
  resetModelDefaultAction,
  removeModelSoundAction,
  saveHomepageShowcaseAction,
  saveModelPriceAction,
  saveModelPricesBulkAction,
} from "@/app/actions/adminModelActions";
import ModelCard from "@/components/admin/models/ModelCard";
import { SITE_MODELS, type ModelContent, type SiteModel } from "@/components/admin/models/registry";
import AdminModelEditor from "@/components/admin/models/AdminModelEditor";
import { withoutMusic } from "@/lib/staticCard";
import ClassifyModal from "@/components/admin/models/ClassifyModal";
import ImportedModelsSection from "@/components/admin/models/ImportedModelsSection";
import RenameModelModal from "@/components/admin/models/RenameModelModal";
import CoverModal from "@/components/admin/models/CoverModal";
import PriceModelModal from "@/components/admin/models/PriceModelModal";
import CategoriesManagerSection from "@/components/admin/models/CategoriesManagerSection";
import ModelNamingPanel, { type NamingItem } from "@/components/admin/models/ModelNamingPanel";
import ModelPricingPanel, { type PricingModelItem } from "@/components/admin/models/ModelPricingPanel";
import HomepageShowcaseManager from "@/components/admin/models/HomepageShowcaseManager";
import {
  buildShowcase,
  fetchPinnedShowcaseIds,
  invalidatePinnedShowcaseCache,
  resolveFeaturedShowcase,
} from "@/lib/showcase";
import { suggestModelNames } from "@/lib/modelNaming";
import { modelMatchesQuery } from "@/lib/modelSearch";
import { defaultClassification } from "@/data/mock/invitations";
import { EVENT_TYPES, EVENT_TYPE_ICONS, SERVICE_EVENT_FILTERS } from "@/lib/eventTypes";
import {
  fetchAllServiceCategories,
  type ServiceCategory,
  FALLBACK_CATEGORIES,
  getCategorySlugForModel,
} from "@/lib/serviceCategories";

const KIND_GROUPS: { id: InvitationKind; title: string; icon: string }[] = [
  { id: "animée", title: "Invitations animées", icon: "🎬" },
  { id: "carte", title: "Invitations statiques", icon: "📜" },
  { id: "voeu", title: "Vœux & Célébrations", icon: "🎁" },
  { id: "mot_doux", title: "Mots doux", icon: "💌" },
  { id: "couple", title: "Espace Couple", icon: "❤️" },
];

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Contenu sans le nom ni la couverture (réglages de vitrine) */
const bodyOf = (c: unknown) => {
  if (!c || typeof c !== "object") return null;
  const { model_name: _n, model_cover: _c, model_deleted: _d, ...rest } = c as Record<string, unknown>;
  return Object.keys(rest).length ? rest : null;
};

function status(row?: ModelDefaultRow) {
  if (row?.is_hidden) return { label: "Retiré du site", cls: "bg-gray-900/85 text-white" };
  if (bodyOf(row?.draft_content) && !same(bodyOf(row?.draft_content), bodyOf(row?.content))) return { label: "Modifications non publiées", cls: "bg-amber-100 text-amber-900" };
  if (bodyOf(row?.content)) return { label: "Publié · personnalisé", cls: "bg-[#b8924a] text-white" };
  return { label: "En ligne · version d'origine", cls: "bg-white/90 text-gray-700" };
}

/** Studio admin fusionné : modèles d'invitation et gestion des catégories & tarifs associés. */
export default function AdminModelsStudioPage() {
  const [supabase] = useState(() => createClient());
  const [activeTab, setActiveTab] = useState<"modeles" | "tarifs" | "vitrine" | "categories" | "noms">("modeles");
  const [rows, setRows] = useState<Record<string, ModelDefaultRow>>({});
  const [customModels, setCustomModels] = useState<CustomModelRow[]>([]);
  const [modelPrices, setModelPrices] = useState<ModelPriceMap>({});
  const [pinnedShowcaseIds, setPinnedShowcaseIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>(FALLBACK_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [classifyingId, setClassifyingId] = useState<string | null>(null);
  const [renamingModel, setRenamingModel] = useState<SiteModel | null>(null);
  const [coverModel, setCoverModel] = useState<SiteModel | null>(null);
  const [pricingModel, setPricingModel] = useState<SiteModel | null>(null);
  const [kindFilter, setKindFilter] = useState<"Tous" | InvitationKind>("Tous");
  const [eventFilter, setEventFilter] = useState<string>("Tous");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Détection du paramètre d'URL tab=...
  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const tab = sp.get("tab");
      if (tab === "categories") {
        setActiveTab("categories");
      } else if (tab === "noms") {
        setActiveTab("noms");
      } else if (tab === "vitrine") {
        setActiveTab("vitrine");
      } else if (tab === "tarifs" || tab === "pricing") {
        setActiveTab("tarifs");
      }
    }
  }, []);

  const load = useCallback(async (force = false) => {
    if (force) {
      invalidateModelDefaultsCache();
      invalidateCustomModelsCache();
      invalidatePinnedShowcaseCache();
      invalidateModelPricesCache();
    }
    try {
      const [modelRows, customs, cats, pinnedIds, pricesMap] = await Promise.all([
        fetchModelDefaults(supabase, force),
        fetchCustomModels(supabase, { force }),
        fetchAllServiceCategories(supabase),
        fetchPinnedShowcaseIds(supabase, force),
        fetchModelPrices(supabase, force),
      ]);
      setRows(modelRows);
      setCustomModels(customs);
      setCategories(cats);
      setPinnedShowcaseIds(pinnedIds);
      setModelPrices(pricesMap);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    load();

    const unsubSyncModels = subscribeToSync("models", () => load(true));
    const unsubSyncCats = subscribeToSync("categories", () => load(true));

    const channel = supabase
      .channel("admin_models_studio_realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "invitation_model_defaults" }, () => load(true))
      .on("postgres_changes", { event: "*", schema: "public", table: "custom_invitation_models" }, () => load(true))
      .subscribe();

    return () => {
      unsubSyncModels();
      unsubSyncCats();
      supabase.removeChannel(channel);
    };
  }, [load, supabase]);

  const workingContent = (m: SiteModel) => m.fill(rows[m.id]?.draft_content ?? rows[m.id]?.content ?? m.original);

  const act = async (model: SiteModel, action: () => Promise<void>, done: string) => {
    setBusyId(model.id);
    setNotice(null);
    try {
      await action();
      setNotice({ ok: true, text: done });
      broadcastChange("models");
      await load(true);
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : "Une erreur est survenue." });
    } finally {
      setBusyId(null);
    }
  };

  const editing = SITE_MODELS.find((m) => m.id === editingId) ?? null;
  const classifying = SITE_MODELS.find((m) => m.id === classifyingId) ?? null;
  const classOf = (m: SiteModel) => classificationOf(rows[m.id], defaultClassification(m.id));
  const currentName = (m: SiteModel) => modelNameOf(rows[m.id], m.name);

  // Modèles supprimés : hors du studio, restaurables plus bas
  const activeModels = SITE_MODELS.filter((m) => !isModelDeleted(rows[m.id]));
  const deletedModels = SITE_MODELS.filter((m) => isModelDeleted(rows[m.id]));
  const groups = KIND_GROUPS.filter((g) => kindFilter === "Tous" || kindFilter === g.id)
    .map((g) => ({
      ...g,
      models: activeModels.filter((m) => {
        const c = classOf(m);
        if (c.type !== g.id) return false;
        if (eventFilter !== "Tous" && !c.events.includes(eventFilter)) return false;
        if (searchQuery.trim()) {
          return modelMatchesQuery(searchQuery, {
            id: m.id,
            name: `${currentName(m)} ${m.name}`,
            events: c.events,
            kind: c.type,
          });
        }
        return true;
      }),
    }))
    .filter((g) => g.models.length || kindFilter !== "Tous");

  // Événements réellement disponibles dans le dashboard admin pour le format actif (compteur > 0 uniquement !)
  const availableEvents = useMemo(() => {
    const filteredBuiltin = activeModels.filter((m) => {
      const c = classOf(m);
      return kindFilter === "Tous" || c.type === kindFilter;
    });

    const filteredCustom = customModels.filter((m) => {
      if (m.status === "hidden") return false;
      return kindFilter === "Tous" || m.invitation_type === kindFilter;
    });

    const counts: Record<string, number> = {};
    for (const evt of EVENT_TYPES) {
      const bCount = filteredBuiltin.filter((m) => classOf(m).events.includes(evt)).length;
      const cCount = filteredCustom.filter((m) => (m.event_types || []).includes(evt)).length;
      const total = bCount + cCount;
      if (total > 0) {
        counts[evt] = total;
      }
    }

    const list = Object.keys(counts).map((name) => ({
      name,
      count: counts[name],
      icon: EVENT_TYPE_ICONS[name as keyof typeof EVENT_TYPE_ICONS] || "🎉",
    }));

    list.sort((a, b) => {
      const idxA = (EVENT_TYPES as readonly string[]).indexOf(a.name as any);
      const idxB = (EVENT_TYPES as readonly string[]).indexOf(b.name as any);
      return (idxA >= 0 ? idxA : 999) - (idxB >= 0 ? idxB : 999);
    });

    const totalMatching = filteredBuiltin.length + filteredCustom.length;
    return { list, total: totalMatching };
  }, [activeModels, customModels, kindFilter, rows]);

  // Réinitialiser automatiquement le filtre d'événement s'il n'existe plus dans les événements disponibles
  useEffect(() => {
    if (eventFilter !== "Tous") {
      const exists = availableEvents.list.some((e) => e.name === eventFilter);
      if (!exists) {
        setEventFilter("Tous");
      }
    }
  }, [availableEvents, eventFilter]);

  const kindCount = (k: "Tous" | InvitationKind) => {
    if (k === "Tous") {
      const builtin = activeModels.filter((m) => !rows[m.id]?.is_hidden).length;
      const custom = customModels.filter((m) => m.status !== "hidden").length;
      return builtin + custom;
    }
    const builtin = activeModels.filter((m) => !rows[m.id]?.is_hidden && classOf(m).type === k).length;
    const custom = customModels.filter((m) => m.status !== "hidden" && m.invitation_type === k).length;
    return builtin + custom;
  };

  // Système de nommage : tous les modèles (importés + modèles du site), avec leur nom d'origine
  const namingItems = useMemo<NamingItem[]>(() => [
    ...customModels.map((m) => ({
      source: "custom" as const,
      key: m.slug,
      name: m.name,
      original: BUILTIN_CUSTOM_MODELS.find((b) => b.slug === m.slug)?.name,
      cover: m.cover_url,
      kind: m.invitation_type,
      events: m.event_types || [],
      hidden: m.status !== "published",
    })),
    ...activeModels.map((m) => ({
      source: "site" as const,
      key: m.id,
      name: currentName(m),
      original: m.name,
      cover: modelCoverOf(rows[m.id], m.image),
      kind: classOf(m).type,
      events: classOf(m).events,
      hidden: !!rows[m.id]?.is_hidden,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [customModels, rows]);

  const saveNamingItem = async (item: NamingItem, name: string) => {
    if (item.source === "site") {
      await saveModelNameAction(item.key, name);
      return;
    }
    const res = await fetch("/api/admin/custom-models", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: item.key, patch: { name } }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || "Nom non enregistré.");
  };

  // Tous les modèles publiés sur le site + classement Top 4 actuel pour la vitrine de l'accueil
  const publishedSiteModels = useMemo(() => buildShowcase(rows, customModels, modelPrices), [rows, customModels, modelPrices]);
  const effectiveShowcaseTop4 = useMemo(
    () => resolveFeaturedShowcase(publishedSiteModels, pinnedShowcaseIds),
    [publishedSiteModels, pinnedShowcaseIds],
  );

  // Liste complète des modèles pour l'onglet Tarifs par modèle
  const pricingItems = useMemo<PricingModelItem[]>(() => [
    ...customModels.map((m) => ({
      source: "custom" as const,
      id: customModelId(m.slug),
      name: m.name,
      cover: m.cover_url,
      kind: m.invitation_type,
      events: m.event_types || [],
      hidden: m.status !== "published",
    })),
    ...activeModels.map((m) => ({
      source: "site" as const,
      id: m.id,
      name: currentName(m),
      cover: modelCoverOf(rows[m.id], m.image),
      kind: classOf(m).type,
      events: classOf(m).events,
      hidden: !!rows[m.id]?.is_hidden,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [customModels, rows]);

  const customPricedCount = useMemo(
    () => pricingItems.filter((it) => !it.hidden && getCustomModelPrice(modelPrices, it.id) !== null).length,
    [pricingItems, modelPrices],
  );

  const kindPriceLabel = (k: InvitationKind) => {
    const subset = pricingItems.filter((it) => !it.hidden && it.kind === k);
    return summarizeKindPricing(subset, k, modelPrices).shortLabel;
  };

  const handleSaveModelPricesBulk = async (updates: Record<string, number | null>) => {
    const res = await saveModelPricesBulkAction(updates);
    setModelPrices(res.prices);
    invalidateModelPricesCache();
    broadcastChange("models");
    await load(true);
    const n = Object.keys(updates).length;
    setNotice({
      ok: true,
      text: `${n} tarif${n > 1 ? "s" : ""} enregistré${n > 1 ? "s" : ""} et publié${n > 1 ? "s" : ""} sur l'ensemble du site et du paiement.`,
    });
  };

  const handleSaveHomepageShowcase = async (modelIds: string[]) => {
    const res = await saveHomepageShowcaseAction(modelIds);
    setPinnedShowcaseIds(res.modelIds);
    invalidatePinnedShowcaseCache();
    broadcastChange("models");
    await load(true);
    setNotice({
      ok: true,
      text:
        res.modelIds.length > 0
          ? `Vitrine d'accueil mise à jour (${res.modelIds.length} modèle${res.modelIds.length > 1 ? "s" : ""} classé${res.modelIds.length > 1 ? "s" : ""}).`
          : "Vitrine d'accueil réinitialisée en ordre automatique.",
    });
  };

  // Compteur de modèles par catégorie pour la section catégories
  const modelsCountByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of activeModels) {
      const c = classOf(m);
      const slug = getCategorySlugForModel({ type: c.type, events: c.events, category: c.events[0] });
      counts[slug] = (counts[slug] || 0) + 1;
    }
    for (const m of customModels) {
      if (m.status !== "hidden") {
        const slug = getCategorySlugForModel({ type: m.invitation_type, events: m.event_types || [], category: m.event_types?.[0] });
        counts[slug] = (counts[slug] || 0) + 1;
      }
    }
    return counts;
  }, [activeModels, customModels, rows]);

  return (
    <div className="max-w-6xl mx-auto w-full space-y-5 sm:space-y-6">
      {/* En-tête principal fusionné */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-[11px] uppercase tracking-[0.25em] text-[#8f6f33] flex items-center gap-1.5 font-bold">
            <Brush size={13} /> Studio des modèles &amp; Catégories
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-gray-900 leading-tight">
            Modèles d&apos;invitation &amp; Catégories
          </h1>
          <p className="text-gray-500 text-sm mt-1 max-w-2xl">
            Ajustez, personnalisez et publiez vos modèles d&apos;invitation, et configurez les catégories de services et tarifs en temps réel.
          </p>
        </div>

        <Link
          href="/invitations"
          target="_blank"
          className="px-3.5 py-2 rounded-xl border border-[#c9a45e]/40 bg-white text-gray-800 text-xs font-semibold hover:bg-[#fbf7f0] flex items-center gap-1.5 transition-colors shadow-2xs"
        >
          <span>Voir la galerie</span>
          <ExternalLink size={13} className="text-[#b8924a]" />
        </Link>
      </div>

      {/* Barre d'onglets fusionnée : Modèles d'invitation, Vitrine Top 4, Catégories & Tarifs, Noms */}
      <div className="flex flex-wrap gap-2 p-1.5 bg-gray-100 rounded-2xl w-fit border border-gray-200">
        <button
          type="button"
          onClick={() => {
            setActiveTab("modeles");
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", window.location.pathname);
            }
          }}
          className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "modeles"
              ? "bg-white text-gray-900 shadow-sm border border-gray-200"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <Brush size={15} className="text-[#b8924a]" />
          <span>Modèles d&apos;invitation</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-bold">
            {activeModels.length + customModels.filter((m) => m.status !== "hidden").length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("tarifs");
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", `${window.location.pathname}?tab=tarifs`);
            }
          }}
          className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "tarifs"
              ? "bg-white text-gray-900 shadow-sm border border-gray-200"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <Banknote size={15} className="text-[#b8924a]" />
          <span>Tarifs par modèle</span>
          {customPricedCount > 0 && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#2b2118] text-[#f5dfaa] font-bold">
              {customPricedCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("vitrine");
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", `${window.location.pathname}?tab=vitrine`);
            }
          }}
          className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "vitrine"
              ? "bg-white text-gray-900 shadow-sm border border-gray-200"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <Star size={15} className="text-[#b8924a] fill-[#b8924a]" />
          <span>Vitrine Accueil (Top 4)</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">
            {pinnedShowcaseIds.length}/4
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("categories");
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", `${window.location.pathname}?tab=categories`);
            }
          }}
          className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "categories"
              ? "bg-white text-gray-900 shadow-sm border border-gray-200"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <Tag size={15} className="text-[#b8924a]" />
          <span>Catégories &amp; Tarifs</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">
            {categories.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("noms");
            if (typeof window !== "undefined") {
              window.history.replaceState(null, "", `${window.location.pathname}?tab=noms`);
            }
          }}
          className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "noms"
              ? "bg-white text-gray-900 shadow-sm border border-gray-200"
              : "text-gray-600 hover:text-black"
          }`}
        >
          <Type size={15} className="text-[#b8924a]" />
          <span>Noms</span>
        </button>
      </div>

      {/* Notification de mise à jour */}
      {notice && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm animate-in slide-in-from-top-2 duration-200 shadow-xs ${
            notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <CheckCircle2 size={16} className="shrink-0" /> {notice.text}
        </div>
      )}

      {/* ONGLET TARIFS PAR MODÈLE : gestion individuelle et par lot du pricing */}
      {activeTab === "tarifs" && (
        loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={28} className="animate-spin text-[#b8924a]" />
          </div>
        ) : (
          <ModelPricingPanel
            items={pricingItems}
            prices={modelPrices}
            onSaveBulk={handleSaveModelPricesBulk}
          />
        )
      )}

      {/* ONGLET VITRINE ACCUEIL : classement des 4 meilleurs modèles affichés sur la page d'accueil */}
      {activeTab === "vitrine" && (
        loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={28} className="animate-spin text-[#b8924a]" />
          </div>
        ) : (
          <HomepageShowcaseManager
            allModels={publishedSiteModels}
            initialPinnedIds={pinnedShowcaseIds}
            onSave={handleSaveHomepageShowcase}
          />
        )
      )}

      {/* ONGLET NOMS : propositions de noms courts pour chaque modèle, enregistrement groupé */}
      {activeTab === "noms" && (
        loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={28} className="animate-spin text-[#b8924a]" />
          </div>
        ) : (
          <ModelNamingPanel
            items={namingItems}
            onSave={saveNamingItem}
            onDone={async (text, ok) => {
              setNotice({ ok, text });
              broadcastChange("models");
              await load(true);
            }}
          />
        )
      )}

      {/* ONGLET 1 : GESTION DES MODÈLES D'INVITATION (STUDIO COMPLET) */}
      {activeTab === "modeles" && (
        <div className="space-y-6">
          {/* Bandeau rapide Vitrine Accueil (Top 4) */}
          <div className="rounded-3xl bg-gradient-to-r from-[#fbf7f0] via-white to-[#fbf7f0] border border-[#e6d7bd] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex -space-x-2 shrink-0">
                {effectiveShowcaseTop4.slice(0, 4).map((m, idx) => (
                  <div
                    key={m.id}
                    className="relative w-10 h-13 rounded-lg overflow-hidden border-2 border-white shadow-sm bg-[#1c140e]"
                    title={`N°${idx + 1} · ${m.name}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.thumbnail} alt={m.name} className="w-full h-full object-cover" />
                    <span className="absolute bottom-0 right-0 px-1 bg-black/80 text-[8px] font-bold text-[#f0d999]">
                      {idx + 1}
                    </span>
                  </div>
                ))}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8f6f33] flex items-center gap-1">
                  <Star size={11} className="fill-[#b8924a] text-[#b8924a]" />
                  Vitrine Accueil · Nos modèles
                </p>
                <p className="text-xs sm:text-sm font-semibold text-gray-900 truncate mt-0.5">
                  {pinnedShowcaseIds.length > 0
                    ? `${pinnedShowcaseIds.length}/4 modèles classés manuellement`
                    : "Affichage automatique — choisissez vos 4 meilleurs modèles"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab("vitrine");
                if (typeof window !== "undefined") {
                  window.history.replaceState(null, "", `${window.location.pathname}?tab=vitrine`);
                }
              }}
              style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold hover:opacity-95 transition-opacity shrink-0 cursor-pointer"
            >
              <Star size={13} className="fill-[#f0d999]" />
              <span>Classer les 4 modèles de l&apos;accueil</span>
            </button>
          </div>

          {/* Studio Toolbar : Formats / Services, Recherche rapide & Événements disponibles */}
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-3.5">
            {/* Ligne 1 : Filtre par format / service */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {(["Tous", "animée", "carte", "voeu", "mot_doux", "couple"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    kindFilter === k
                      ? "bg-[#2b2118] text-[#f5eee1] border-[#2b2118] shadow-xs"
                      : "border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <span>
                    {k === "Tous"
                      ? "✨ Tous les formats"
                      : k === "animée"
                      ? `🎬 Animées · ${kindPriceLabel("animée")}`
                      : k === "carte"
                      ? `📜 Cartes · ${kindPriceLabel("carte")}`
                      : k === "voeu"
                      ? `🎁 Vœux · ${kindPriceLabel("voeu")}`
                      : k === "mot_doux"
                      ? `💌 Mots doux · ${kindPriceLabel("mot_doux")}`
                      : `❤️ Couple · ${kindPriceLabel("couple")}`}
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    kindFilter === k ? "bg-white/20 text-[#f5eee1]" : "bg-gray-100 text-gray-600"
                  }`}>
                    {kindCount(k)}
                  </span>
                </button>
              ))}
            </div>

            {/* Ligne 2 : Recherche en direct & Filtres actifs */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-gray-100">
              <div className="relative w-full sm:w-80">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher : musulman, église, baptême, carte, nom…"
                  className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30 focus:border-[#b8924a] transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-0.5 cursor-pointer"
                    title="Effacer la recherche"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* Indicateur de filtre actif et bouton réinitialiser */}
              {(kindFilter !== "Tous" || eventFilter !== "Tous" || searchQuery) && (
                <div className="flex items-center gap-2 text-xs text-gray-600 self-end sm:self-center">
                  <span>
                    Filtre actif :{" "}
                    <strong className="text-gray-900">
                      {kindFilter !== "Tous" ? kindFilter : ""}
                      {kindFilter !== "Tous" && eventFilter !== "Tous" ? " · " : ""}
                      {eventFilter !== "Tous" ? eventFilter : ""}
                      {searchQuery ? ` « ${searchQuery} »` : ""}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setKindFilter("Tous");
                      setEventFilter("Tous");
                      setSearchQuery("");
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#b8924a] hover:underline cursor-pointer ml-1"
                  >
                    <RotateCcw size={11} /> Réinitialiser
                  </button>
                </div>
              )}
            </div>

            {/* Ligne 3 : Événements réellement disponibles (compteur > 0 uniquement !) */}
            {availableEvents.list.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-gray-100">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 shrink-0 mr-1">Événements :</span>
                <button
                  type="button"
                  onClick={() => setEventFilter("Tous")}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                    eventFilter === "Tous" ? "bg-[#b8924a] text-white shadow-2xs" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  Tous ({availableEvents.total})
                </button>
                {availableEvents.list.map((evt) => (
                  <button
                    key={evt.name}
                    type="button"
                    onClick={() => setEventFilter(evt.name)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all ${
                      eventFilter === evt.name
                        ? "bg-[#2b2118] text-[#f5eee1] shadow-2xs font-semibold"
                        : "bg-gray-50 border border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-100"
                    }`}
                  >
                    <span>{evt.icon}</span>
                    <span>{evt.name}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      eventFilter === evt.name ? "bg-white/20 text-[#f5eee1]" : "bg-gray-200 text-gray-600"
                    }`}>
                      {evt.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Section Modèles importés (ZIP / HTML) avec filtre de recherche */}
          <ImportedModelsSection
            kindFilter={kindFilter}
            eventFilter={eventFilter}
            searchQuery={searchQuery}
            modelPrices={modelPrices}
            onReload={() => load(true)}
            onNotice={setNotice}
          />

          {/* Grille des modèles du site regroupés par type */}
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={28} className="animate-spin text-[#b8924a]" />
            </div>
          ) : groups.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-12 text-center text-sm text-gray-500">
              Aucun modèle dans cette catégorie.
            </div>
          ) : (
            groups.map((group) => (
              <section key={group.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-serif text-xl sm:text-2xl text-gray-900">
                    <span>{group.icon}</span>
                    <span>{group.title}</span>
                    <span className="text-xs font-sans text-gray-400">({group.models.length})</span>
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {group.models.map((model) => {
                    const row = rows[model.id];
                    const name = currentName(model);
                    const st = status(row);
                    const cls = classOf(model);
                    const customPrice = getCustomModelPrice(modelPrices, model.id);
                    const effectivePrice = resolveModelPrice(model.id, cls.type, modelPrices);
                    return (
                      <ModelCard
                        key={model.id}
                        name={name}
                        originalName={model.name}
                        cover={modelCoverOf(row, model.image)}
                        status={st}
                        presence={row?.is_hidden ? "hidden" : "online"}
                        kind={cls.type}
                        events={cls.events}
                        priceFcfa={effectivePrice}
                        isCustomPrice={customPrice !== null}
                        info={row?.published_at ? `Publié le ${formatDate(row.published_at)}` : row ? `Modifié le ${formatDate(row.updated_at)}` : "Contenu d'origine du modèle"}
                        busy={busyId === model.id}
                        viewUrl={model.liveUrl}
                        onOpen={() => {
                          setNotice(null);
                          setEditingId(model.id);
                        }}
                        onRename={() => setRenamingModel(model)}
                        onClassify={() => setClassifyingId(model.id)}
                        onCover={() => setCoverModel(model)}
                        onPrice={() => setPricingModel(model)}
                        onPublish={async () => act(model, async () => {
                          const res = await fetch("/api/admin/model-defaults", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "publish",
                              modelId: model.id,
                              content: classOf(model).type === "carte" ? withoutMusic(workingContent(model)) : workingContent(model),
                              customName: name,
                            }),
                          });
                          const d = await res.json().catch(() => ({}));
                          if (!res.ok) throw new Error(d.error || "Publication impossible.");
                        }, `« ${name} » est publié sur le site.`)}
                        onShow={async () => act(model, async () => { await setModelHiddenAction(model.id, false); }, `« ${name} » est de retour sur le site.`)}
                        onHide={async () => {
                          if (!confirm(`Retirer « ${name} » du site ? Il n'apparaîtra plus dans les galeries ni à la création d'événement. Les invitations déjà achetées restent intactes.`)) return;
                          await act(model, async () => { await setModelHiddenAction(model.id, true); }, `« ${name} » est retiré du site.`);
                        }}
                        onDelete={async () => {
                          if (!confirm(`Supprimer « ${name} » ? Il disparaît du studio et du site. Les invitations déjà achetées restent intactes, et vous pourrez le restaurer depuis « Modèles supprimés ».`)) return;
                          await act(model, async () => { await setModelDeletedAction(model.id, true); }, `« ${name} » est supprimé.`);
                        }}
                        extra={[
                          {
                            label: "Supprimer le son",
                            icon: <VolumeX size={14} className="text-red-500" />,
                            title: "Supprimer définitivement tout son ou musique d'origine sur ce modèle",
                            onClick: async () => {
                              if (!confirm(`Supprimer le son d'origine de « ${name} » ?\n\nLe modèle sera mis à jour sans musique ni son sur l'ensemble du site.`)) return;
                              await act(
                                model,
                                () => removeModelSoundAction(model.id),
                                `Le son d'origine de « ${name} » a été supprimé. Le modèle est désormais silencieux.`
                              );
                            },
                          },
                          {
                            label: "Version d'origine",
                            icon: <RotateCcw size={14} />,
                            disabled: !(row?.content || row?.draft_content || row?.name),
                            onClick: async () => {
                              if (!confirm(`Rétablir la version d'origine de « ${name} » ? Vos ajustements (nom, textes, photos) seront effacés.`)) return;
                              await act(model, () => resetModelDefaultAction(model.id, true), `« ${model.name} » a retrouvé son contenu et nom d'origine.`);
                            },
                          },
                        ]}
                      />
                    );
                  })}
                </div>
              </section>
            ))
          )}

          {deletedModels.length > 0 && (
            <details className="rounded-3xl border border-gray-100 bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold text-gray-700">Modèles supprimés · {deletedModels.length}</summary>
              <ul className="mt-3 divide-y divide-gray-100">
                {deletedModels.map((model) => (
                  <li key={model.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-sm text-gray-700 truncate">{currentName(model)}</span>
                    <button
                      type="button"
                      disabled={busyId === model.id}
                      onClick={async () => act(model, async () => { await setModelDeletedAction(model.id, false); }, `« ${currentName(model)} » est restauré (retiré du site jusqu'à sa remise en ligne).`)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw size={13} /> Restaurer
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* ONGLET 2 : GESTION FUSIONNÉE DES CATÉGORIES & TARIFS */}
      {activeTab === "categories" && (
        <CategoriesManagerSection
          categories={categories}
          onReload={() => load(true)}
          onNotice={setNotice}
          modelsCountByCategory={modelsCountByCategory}
        />
      )}

      {/* Modales du studio */}
      {coverModel && (
        <CoverModal
          modelName={currentName(coverModel)}
          current={modelCoverOf(rows[coverModel.id], coverModel.image)}
          original={coverModel.image}
          onClose={() => setCoverModel(null)}
          onSave={async (url) => {
            await saveModelCoverAction(coverModel.id, url);
            setCoverModel(null);
            setNotice({ ok: true, text: `La photo de couverture de « ${currentName(coverModel)} » est à jour sur le site.` });
            await load(true);
          }}
        />
      )}

      {renamingModel && (
        <RenameModelModal
          modelName={currentName(renamingModel)}
          originalName={renamingModel.name}
          modelImage={renamingModel.image}
          suggestions={suggestModelNames({ key: renamingModel.id, name: renamingModel.name, kind: classOf(renamingModel).type, events: classOf(renamingModel).events })}
          onClose={() => setRenamingModel(null)}
          onSave={async (newName) => {
            await saveModelNameAction(renamingModel.id, newName);
            setRenamingModel(null);
            setNotice({
              ok: true,
              text: `L'invitation s'appelle désormais « ${newName} » sur l'ensemble du site.`,
            });
            broadcastChange("models");
            await load(true);
          }}
        />
      )}

      {pricingModel && (
        <PriceModelModal
          modelName={currentName(pricingModel)}
          modelImage={modelCoverOf(rows[pricingModel.id], pricingModel.image)}
          kind={classOf(pricingModel).type}
          currentCustomPrice={getCustomModelPrice(modelPrices, pricingModel.id)}
          onClose={() => setPricingModel(null)}
          onSave={async (priceFcfa) => {
            const res = await saveModelPriceAction(pricingModel.id, priceFcfa);
            setModelPrices(res.prices);
            setPricingModel(null);
            setNotice({
              ok: true,
              text:
                priceFcfa !== null
                  ? `Tarif de « ${currentName(pricingModel)} » mis à jour : ${priceFcfa.toLocaleString("fr-FR")} FCFA.`
                  : `Tarif de « ${currentName(pricingModel)} » rétabli au barème par défaut.`,
            });
            broadcastChange("models");
            await load(true);
          }}
        />
      )}

      {classifying && (
        <ClassifyModal
          modelName={currentName(classifying)}
          initial={classOf(classifying)}
          onClose={() => setClassifyingId(null)}
          onSave={async (c) => {
            await saveModelClassificationAction(classifying.id, c);
            setClassifyingId(null);
            setNotice({ ok: true, text: `« ${currentName(classifying)} » est classé : ${c.type} · ${c.events.join(", ")}.` });
            await load(true);
          }}
        />
      )}

      {editing && (
        <AdminModelEditor
          model={editing}
          modelName={currentName(editing)}
          isStatic={classOf(editing).type === "carte"}
          initial={workingContent(editing)}
          onClose={() => setEditingId(null)}
          onSave={async (content: ModelContent, newName?: string) => {
            const res = await fetch("/api/admin/model-defaults", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "draft", modelId: editing.id, content, customName: newName }),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || "Sauvegarde impossible.");
            await load(true);
          }}
          onPublish={async (content: ModelContent, newName?: string) => {
            const res = await fetch("/api/admin/model-defaults", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "publish",
                modelId: editing.id,
                content: classOf(editing).type === "carte" ? withoutMusic(content) : content,
                customName: newName,
              }),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.error || "Publication impossible.");
            await load(true);
          }}
        />
      )}
    </div>
  );
}
