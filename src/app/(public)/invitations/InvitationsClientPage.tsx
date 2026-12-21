"use client";

import { mockInvitationModels, defaultClassification } from "@/data/mock/invitations";
import { ArrowRight, Search, X, RotateCcw } from "lucide-react";
import Link from "next/link";
import ModelCard from "@/components/landing/ModelCard";
import { useEffect, useState, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import {
  classificationOf,
  fetchModelDefaults,
  invalidateModelDefaultsCache,
  modelCoverOf,
  modelNameOf,
  isModelDeleted,
  type ModelDefaultRow,
} from "@/lib/modelDefaults";
import {
  customModelId,
  customModelUrl,
  fetchCustomModels,
  invalidateCustomModelsCache,
  type CustomModelRow,
} from "@/lib/customModels";
import { subscribeToSync } from "@/lib/syncService";
import { previewHref } from "@/lib/modelPreview";
import {
  fetchServiceCategories,
  modelMatchesCategory,
  modelMatchesFormat,
  modelMatchesEvent,
  type InvitationFormatFilter,
  type ServiceCategory,
  FALLBACK_CATEGORIES,
} from "@/lib/serviceCategories";
import { EVENT_TYPES } from "@/lib/eventTypes";
import { modelMatchesQuery } from "@/lib/modelSearch";
import {
  fetchModelPrices,
  invalidateModelPricesCache,
  resolveModelPrice,
  summarizeKindPricing,
  type ModelPriceMap,
} from "@/lib/modelPricing";

interface InvitationsClientPageProps {
  initialRows?: Record<string, ModelDefaultRow>;
  initialCustoms?: CustomModelRow[];
  initialCategories?: ServiceCategory[];
  initialPrices?: ModelPriceMap;
}

function normalizeCategoryAndFormat(
  rawCat: string | null,
  rawFormat: string | null,
): { category: string; format: InvitationFormatFilter } {
  const c = (rawCat || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  const f = (rawFormat || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  let format: InvitationFormatFilter = "all";
  if (f === "carte" || f === "cartes" || f === "statique" || f === "statiques") {
    format = "statique";
  } else if (f === "animee" || f === "animees" || f === "video") {
    format = "animée";
  }

  if (c === "voeux" || c === "voeu") {
    return { category: "voeux", format: "all" };
  }
  if (c === "mots_doux" || c === "mots-doux" || c === "mot_doux" || c === "mot-doux" || c === "mots doux" || c === "mot doux") {
    return { category: "mots_doux", format: "all" };
  }
  if (c === "couple" || c === "espace_couple" || c === "espace-couple" || c === "invitations_couple") {
    return { category: "couple", format: "all" };
  }
  if (c === "carte" || c === "cartes" || c === "statique" || c === "statiques") {
    return { category: "invitations", format: "statique" };
  }
  if (c === "animee" || c === "animees") {
    return { category: "invitations", format: "animée" };
  }
  if (c === "invitations" || c === "invitation" || c === "evenementielles") {
    return { category: "invitations", format };
  }
  if (c && c !== "tous" && c !== "all") {
    return { category: rawCat!.toLowerCase().trim(), format };
  }
  if (format !== "all") {
    return { category: "invitations", format };
  }
  return { category: "tous", format: "all" };
}

function InvitationsClientPageInner({
  initialRows = {},
  initialCustoms = [],
  initialCategories = FALLBACK_CATEGORIES,
  initialPrices = {},
}: InvitationsClientPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialParsed = normalizeCategoryAndFormat(
    searchParams.get("cat") || searchParams.get("category"),
    searchParams.get("format") || searchParams.get("type"),
  );

  const [selectedCategory, setSelectedCategory] = useState<string>(initialParsed.category);
  const [selectedFormat, setSelectedFormat] = useState<InvitationFormatFilter>(initialParsed.format);
  const [selectedEvent, setSelectedEvent] = useState<string>(() => searchParams.get("event") || searchParams.get("evt") || "all");
  const [searchQuery, setSearchQuery] = useState<string>(() => searchParams.get("q") || searchParams.get("search") || "");
  const [categories, setCategories] = useState<ServiceCategory[]>(initialCategories);
  const [rows, setRows] = useState<Record<string, ModelDefaultRow>>(initialRows);
  const [customs, setCustoms] = useState<CustomModelRow[]>(initialCustoms);
  const [modelPrices, setModelPrices] = useState<ModelPriceMap>(initialPrices);

  // Synchronisation réactive à chaque changement d'URL (clic Vœux, Mots doux, Couple, Statique, Animée depuis n'importe quel menu)
  useEffect(() => {
    const rawCat = searchParams.get("cat") || searchParams.get("category");
    const rawFmt = searchParams.get("format") || searchParams.get("type");
    const fromEvent = searchParams.get("event") || searchParams.get("evt") || "all";
    const fromQuery = searchParams.get("q") || searchParams.get("search") || "";
    const parsed = normalizeCategoryAndFormat(rawCat, rawFmt);

    setSelectedCategory(parsed.category);
    setSelectedFormat(parsed.format);
    setSelectedEvent(fromEvent);
    setSearchQuery(fromQuery);
  }, [searchParams]);

  const syncUrlParams = (catSlug: string, fmt: InvitationFormatFilter) => {
    const params = new URLSearchParams();
    if (catSlug && catSlug !== "tous" && catSlug !== "all") params.set("cat", catSlug);
    if (fmt && fmt !== "all") params.set("format", fmt);
    const qs = params.toString();
    router.replace(qs ? `/invitations?${qs}` : "/invitations", { scroll: false });
  };

  const handleSelectCategory = (catSlug: string) => {
    const slug = catSlug.toLowerCase();
    setSelectedCategory(slug);
    setSelectedFormat("all");
    setSelectedEvent("all");
    syncUrlParams(slug, "all");
  };

  const handleSelectFormat = (fmt: InvitationFormatFilter) => {
    setSelectedFormat(fmt);
    setSelectedEvent("all");
    syncUrlParams(selectedCategory, fmt);
  };

  // Synchronisation temps réel
  useEffect(() => {
    const supabase = createClient();
    const reload = async (force = false) => {
      if (force) {
        invalidateModelDefaultsCache();
        invalidateCustomModelsCache();
        invalidateModelPricesCache();
      }
      const [modelRows, customRows, serviceCats, pricesMap] = await Promise.all([
        fetchModelDefaults(supabase, force),
        fetchCustomModels(supabase, { publishedOnly: true, force }),
        fetchServiceCategories(supabase, force),
        fetchModelPrices(supabase, force),
      ]);
      setRows(modelRows);
      setCustoms(customRows);
      setModelPrices(pricesMap);
      if (serviceCats && serviceCats.length > 0) setCategories(serviceCats);
    };

    // Rechargement frais au montage pour garantir que les classements/filtres modifiés dans l'admin sont toujours à jour
    reload(true);

    const unsubSyncModels = subscribeToSync("models", () => reload(true));
    const unsubSyncCats = subscribeToSync("categories", () => reload(true));

    const channel = supabase
      .channel("invitations_gallery_realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "invitation_model_defaults" },
        () => reload(true)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "custom_invitation_models" },
        () => reload(true)
      )
      .subscribe();

    return () => {
      unsubSyncModels();
      unsubSyncCats();
      supabase.removeChannel(channel);
    };
  }, []);

  // Modèles publiés sur le site
  const siteModels = useMemo(() => {
    const isExcluded = (idOrSlug: string) => {
      const slug = idOrSlug.replace(/^(custom:|invit-)/, "");
      const cid = customModelId(slug);
      const invId = `invit-${slug}`;
      const r = rows[idOrSlug] || rows[cid] || rows[slug] || rows[invId];
      if (!r) return false;
      return r.is_hidden || isModelDeleted(r);
    };

    const builtIn = mockInvitationModels
      .filter((m) => !isExcluded(m.id))
      .map((m) => {
        const c = classificationOf(rows[m.id], defaultClassification(m.id));
        return {
          ...m,
          name: modelNameOf(rows[m.id], m.name),
          thumbnail: modelCoverOf(rows[m.id], m.thumbnail),
          type: c.type,
          category: (c.events[0] ?? m.category) as (typeof mockInvitationModels)[number]["category"],
          events: c.events,
          priceFcfa: resolveModelPrice(m.id, c.type, modelPrices),
        };
      });

    const imported = customs
      .filter((m) => m.status === "published" && !isExcluded(m.slug))
      .map((m) => {
        const mockMatch = mockInvitationModels.find(
          (b) => b.id === `invit-${m.slug}` || b.liveUrl?.includes(m.slug)
        );
        const id = customModelId(m.slug);
        return {
          id,
          name: m.name,
          type: m.invitation_type,
          category: (m.event_types?.[0] ?? mockMatch?.category ?? "Mariage") as (typeof mockInvitationModels)[number]["category"],
          events: Array.isArray(m.event_types) && m.event_types.length > 0 ? m.event_types : (mockMatch?.events || []),
          thumbnail: m.cover_url || mockMatch?.thumbnail || "/invit-velours-cover.jpg",
          isPremium: true,
          description: mockMatch?.description || "Création exclusive Evenium, personnalisable de A à Z.",
          liveUrl: customModelUrl(m),
          priceFcfa: resolveModelPrice(id, m.invitation_type, modelPrices),
        };
      });

    const seenSlugs = new Set(imported.map((m) => m.id.replace(/^custom:/, "")));
    const filteredBuiltIn = builtIn.filter((m) => {
      const slug = m.id.replace(/^invit-/, "");
      return !seenSlugs.has(slug);
    });

    return [...imported, ...filteredBuiltIn];
  }, [rows, customs, modelPrices]);

  // Onglets éditoriaux épurés (sans emojis ni bruit visuel)
  const categoryTabs = useMemo(() => {
    const allTab = {
      slug: "tous",
      label: "Tous",
      count: siteModels.length,
    };
    const dynamicTabs = categories.map((cat) => ({
      slug: cat.slug,
      label: cat.label,
      count: siteModels.filter((m) => modelMatchesCategory(m, cat.slug)).length,
    }));
    return [allTab, ...dynamicTabs];
  }, [categories, siteModels]);

  // Formats disponibles pour les Invitations événementielles (Animées vs Cartes statiques)
  const formatCounts = useMemo(() => {
    const base =
      selectedCategory === "tous" || selectedCategory === "all"
        ? siteModels
        : siteModels.filter((m) => modelMatchesCategory(m, selectedCategory));
    const animeeModels = base.filter((m) => modelMatchesFormat(m, "animée"));
    const statiqueModels = base.filter((m) => modelMatchesFormat(m, "statique"));
    return {
      all: base.length,
      animee: animeeModels.length,
      statique: statiqueModels.length,
      animeePriceLabel: summarizeKindPricing(animeeModels, "animée", modelPrices).shortLabel,
      statiquePriceLabel: summarizeKindPricing(statiqueModels, "carte", modelPrices).shortLabel,
    };
  }, [siteModels, selectedCategory, modelPrices]);

  const showFormatSwitch =
    (selectedCategory === "invitations" ||
      selectedCategory === "evenementielles" ||
      selectedCategory === "tous") &&
    (formatCounts.animee > 0 || formatCounts.statique > 0);

  // Événements disponibles (compteur > 0 uniquement)
  const availableEvents = useMemo(() => {
    const base = siteModels.filter((m) => {
      if (selectedCategory !== "tous" && selectedCategory !== "all" && !modelMatchesCategory(m, selectedCategory)) {
        return false;
      }
      if (showFormatSwitch) {
        return modelMatchesFormat(m, selectedFormat);
      }
      return true;
    });

    // Collecter tous les événements réellement classés par l'admin (y compris tout nouvel événement personnalisé)
    const allEventNames = new Set<string>(EVENT_TYPES as readonly string[]);
    for (const m of base) {
      if (Array.isArray(m.events)) {
        for (const e of m.events) {
          if (e && e.trim()) allEventNames.add(e.trim());
        }
      } else if (m.category && String(m.category).trim()) {
        allEventNames.add(String(m.category).trim());
      }
    }

    const counts: Record<string, number> = {};
    for (const evt of allEventNames) {
      const c = base.filter((m) => modelMatchesEvent(m, evt)).length;
      if (c > 0) counts[evt] = c;
    }

    const list = Object.keys(counts).map((name) => ({
      name,
      count: counts[name],
    }));

    list.sort((a, b) => {
      const idxA = (EVENT_TYPES as readonly string[]).indexOf(a.name);
      const idxB = (EVENT_TYPES as readonly string[]).indexOf(b.name);
      return (idxA >= 0 ? idxA : 999) - (idxB >= 0 ? idxB : 999);
    });

    return list;
  }, [siteModels, selectedCategory, selectedFormat, showFormatSwitch]);

  useEffect(() => {
    if (selectedEvent !== "all" && selectedEvent !== "Tous" && selectedEvent !== "tous") {
      const exists = availableEvents.some(
        (e) => e.name.toLowerCase() === selectedEvent.toLowerCase()
      );
      if (!exists) setSelectedEvent("all");
    }
  }, [availableEvents, selectedEvent]);

  // Liste finale filtrée : respecte la catégorie, le format (Animées / Cartes), l'événement ET la recherche
  const filteredModels = useMemo(() => {
    let list = siteModels;
    if (selectedCategory !== "tous" && selectedCategory !== "all") {
      list = list.filter((m) => modelMatchesCategory(m, selectedCategory));
    }
    if (showFormatSwitch && selectedFormat !== "all") {
      list = list.filter((m) => modelMatchesFormat(m, selectedFormat));
    }
    if (selectedEvent !== "all" && selectedEvent !== "Tous" && selectedEvent !== "tous") {
      list = list.filter((m) => modelMatchesEvent(m, selectedEvent));
    }
    if (searchQuery.trim()) {
      list = list.filter((m) => modelMatchesQuery(searchQuery, m));
    }
    return list;
  }, [siteModels, selectedCategory, selectedFormat, selectedEvent, searchQuery, showFormatSwitch]);

  // Si la recherche est vide dans le filtre actif, compter combien existent dans toute la collection
  const globalSearchCount = useMemo(() => {
    if (!searchQuery.trim() || filteredModels.length > 0) return 0;
    return siteModels.filter((m) => modelMatchesQuery(searchQuery, m)).length;
  }, [searchQuery, filteredModels.length, siteModels]);

  const hasActiveFilter =
    selectedCategory !== "tous" ||
    selectedEvent !== "all" ||
    selectedFormat !== "all" ||
    searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    handleSelectCategory("tous");
    setSelectedEvent("all");
    setSelectedFormat("all");
    setSearchQuery("");
  };

  return (
    <div
      className="min-h-screen overflow-x-clip"
      style={{ backgroundColor: "#fbf7f0", color: "#1d120a" }}
    >
      <main
        className="max-w-7xl mx-auto"
        style={{ padding: "clamp(2.75rem, 6vw, 4.75rem) clamp(1rem, 4vw, 2.5rem)" }}
      >
        {/* 1. EN-TÊTE ÉDITORIAL SOBRISSIME */}
        <header
          className="text-center max-w-2xl mx-auto"
          style={{ marginBottom: "clamp(2rem, 4.5vw, 3.25rem)" }}
        >
          <p
            className="font-semibold uppercase"
            style={{
              fontSize: "0.7rem",
              letterSpacing: "0.28em",
              color: "#8f6f33",
              marginBottom: "0.75rem",
            }}
          >
            Collection
          </p>
          <h1
            className="font-serif not-italic font-normal tracking-tight"
            style={{
              fontSize: "clamp(2.35rem, 5.5vw, 3.85rem)",
              lineHeight: 1.08,
              color: "#1d120a",
            }}
          >
            Nos <span className="italic text-gold-foil font-normal">Modèles</span>
          </h1>
        </header>

        {/* 2. ONGLETS CATÉGORIES — Ligne éditoriale sobre avec soulignement or */}
        <nav
          aria-label="Catégories"
          style={{
            borderBottom: "1px solid #e6dac6",
            marginBottom: "1.5rem",
          }}
        >
          <div
            className="flex items-center justify-start sm:justify-center overflow-x-auto no-scrollbar"
            style={{ gap: "clamp(1.25rem, 3.5vw, 2.5rem)" }}
          >
            {categoryTabs.map((tab) => {
              const isActive = selectedCategory === tab.slug;
              return (
                <button
                  key={tab.slug}
                  type="button"
                  onClick={() => handleSelectCategory(tab.slug)}
                  className="shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                  style={{
                    padding: "0.95rem 0.25rem",
                    fontSize: "1rem",
                    fontWeight: isActive ? 600 : 500,
                    color: isActive ? "#1d120a" : "#4a3d30",
                    borderBottom: isActive ? "2px solid #b8924a" : "2px solid transparent",
                    marginBottom: "-1px",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* 3. BARRE DE FILTRES ORGANISÉE : Format (Animées / Cartes) + Recherche + Événements */}
        <div
          className="flex flex-col"
          style={{
            gap: "1rem",
            marginBottom: "clamp(1.75rem, 3.5vw, 2.5rem)",
          }}
        >
          {/* Ligne 1 : Sélecteur de format bien visible (Invitations animées vs Cartes statiques) + Recherche */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between" style={{ gap: "0.85rem" }}>
            {showFormatSwitch ? (
              <div
                role="tablist"
                aria-label="Format d'invitation"
                className="inline-flex items-center overflow-x-auto no-scrollbar rounded-full"
                style={{
                  backgroundColor: "#f3eadb",
                  border: "1px solid #e4d8c4",
                  padding: "0.25rem",
                  gap: "0.2rem",
                }}
              >
                {(
                  [
                    { id: "all", label: "Tous", count: formatCounts.all, price: "" },
                    { id: "animée", label: "Invitations animées", count: formatCounts.animee, price: formatCounts.animeePriceLabel },
                    { id: "statique", label: "Cartes statiques", count: formatCounts.statique, price: formatCounts.statiquePriceLabel },
                  ] as const
                ).map((f) => {
                  const active = selectedFormat === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectFormat(f.id)}
                      className="shrink-0 whitespace-nowrap rounded-full transition-all cursor-pointer inline-flex items-center"
                      style={{
                        gap: "0.45rem",
                        padding: "0.55rem 1rem",
                        fontSize: "0.88rem",
                        fontWeight: 600,
                        backgroundColor: active ? "#1d120a" : "transparent",
                        color: active ? "#f5dfaa" : "#4a3d30",
                        boxShadow: active ? "0 2px 6px rgba(29,18,10,0.18)" : "none",
                      }}
                    >
                      <span>{f.label}</span>
                      {f.price && (
                        <span
                          style={{
                            fontSize: "0.75rem",
                            fontWeight: 500,
                            opacity: active ? 0.9 : 0.75,
                          }}
                        >
                          · {f.price}
                        </span>
                      )}
                      <span
                        className="rounded-full"
                        style={{
                          fontSize: "0.72rem",
                          padding: "0.1rem 0.45rem",
                          backgroundColor: active ? "rgba(255,255,255,0.16)" : "rgba(29,18,10,0.08)",
                          color: active ? "#ffffff" : "#4a3d30",
                        }}
                      >
                        {f.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="hidden md:block" />
            )}

            <div className="relative w-full md:w-auto md:min-w-[260px] md:max-w-[380px] md:flex-[1_1_280px]">
              <Search
                size={17}
                style={{
                  position: "absolute",
                  left: "0.95rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#8f6f33",
                }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher : mariage musulman, église, baptême, carte…"
                className="w-full rounded-full focus:outline-none transition-all"
                style={{
                  padding: "0.72rem 2.2rem 0.72rem 2.65rem",
                  fontSize: "15px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #d9c9ad",
                  color: "#1d120a",
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Effacer la recherche"
                  className="cursor-pointer"
                  style={{
                    position: "absolute",
                    right: "0.75rem",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "#8f8170",
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Ligne 2 : Filtres par événement (Mariage, Baptême, Anniversaire…) */}
          {availableEvents.length > 0 && (
            <div
              className="flex items-center overflow-x-auto no-scrollbar"
              style={{ gap: "0.5rem", padding: "0.15rem 0" }}
            >
              <button
                type="button"
                onClick={() => setSelectedEvent("all")}
                className="shrink-0 whitespace-nowrap rounded-full transition-all cursor-pointer"
                style={{
                  padding: "0.55rem 1.15rem",
                  fontSize: "0.9rem",
                  fontWeight: 600,
                  backgroundColor: selectedEvent === "all" ? "#1d120a" : "#ffffff",
                  color: selectedEvent === "all" ? "#f5dfaa" : "#1d120a",
                  border: selectedEvent === "all" ? "1px solid #1d120a" : "1px solid #d9c9ad",
                }}
              >
                Tous les événements
              </button>

              {availableEvents.map((evt) => {
                const isSelected = selectedEvent.toLowerCase() === evt.name.toLowerCase();
                return (
                  <button
                    key={evt.name}
                    type="button"
                    onClick={() => setSelectedEvent(isSelected ? "all" : evt.name)}
                    className="shrink-0 whitespace-nowrap rounded-full transition-all cursor-pointer inline-flex items-center"
                    style={{
                      gap: "0.4rem",
                      padding: "0.55rem 1.15rem",
                      fontSize: "0.9rem",
                      fontWeight: isSelected ? 600 : 500,
                      backgroundColor: isSelected ? "#1d120a" : "#ffffff",
                      color: isSelected ? "#f5dfaa" : "#1d120a",
                      border: isSelected ? "1px solid #1d120a" : "1px solid #d9c9ad",
                    }}
                  >
                    <span>{evt.name}</span>
                    <span
                      className="rounded-full"
                      style={{
                        fontSize: "0.72rem",
                        padding: "0.05rem 0.4rem",
                        backgroundColor: isSelected ? "rgba(255,255,255,0.16)" : "#f3eadb",
                        color: isSelected ? "#f5dfaa" : "#6b5434",
                      }}
                    >
                      {evt.count}
                    </span>
                    {isSelected && <X size={12} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Barre de compteur discrète */}
        <div
          className="flex items-center justify-between"
          style={{ marginBottom: "1.25rem", fontSize: "0.9rem", color: "#4a3d30" }}
        >
          <span>
            <strong style={{ color: "#1d120a", fontWeight: 600 }}>{filteredModels.length}</strong>{" "}
            {filteredModels.length > 1 ? "créations" : "création"}
          </span>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center cursor-pointer hover:underline"
              style={{ gap: "0.35rem", color: "#8f6f33", fontWeight: 600, fontSize: "0.76rem" }}
            >
              <RotateCcw size={12} />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>

        {/* 4. GRILLE DES MODÈLES (centrée et généreuse même avec 1 ou 2 modèles) */}
        {filteredModels.length > 0 ? (
          <div
            className={
              filteredModels.length === 1
                ? "grid grid-cols-1 mx-auto"
                : filteredModels.length === 2
                  ? "grid grid-cols-2 mx-auto"
                  : filteredModels.length === 3
                    ? "grid grid-cols-2 sm:grid-cols-3 mx-auto"
                    : "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
            }
            style={{
              maxWidth:
                filteredModels.length === 1
                  ? "240px"
                  : filteredModels.length === 2
                    ? "520px"
                    : filteredModels.length === 3
                      ? "800px"
                      : "100%",
              gap: "clamp(1.75rem, 3vw, 2.5rem) clamp(1rem, 2.5vw, 2rem)",
            }}
          >
            {filteredModels.map((model) => (
              <ModelCard
                key={model.id}
                href={previewHref(model, selectedCategory)}
                name={model.name}
                image={model.thumbnail}
                kind={model.type as "animée" | "carte" | "voeu" | "mot_doux" | "couple"}
                priceFcfa={model.priceFcfa}
                eyebrow={model.category || "Evenium"}
                sizes={
                  filteredModels.length <= 2
                    ? "(min-width: 640px) 240px, 60vw"
                    : "(min-width: 1280px) 18vw, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw"
                }
              />
            ))}
          </div>
        ) : (
          <div
            className="text-center max-w-md mx-auto"
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "1.75rem",
              border: "1px solid #e6dac6",
              padding: "clamp(2rem, 5vw, 3rem)",
              margin: "2rem auto",
            }}
          >
            <h2
              className="font-serif"
              style={{ fontSize: "1.5rem", color: "#1d120a", marginBottom: "0.6rem" }}
            >
              {searchQuery.trim() ? "Aucun modèle dans ce filtre" : "Bientôt disponible"}
            </h2>
            <p
              style={{
                fontSize: "0.9rem",
                color: "#6b5d4f",
                marginBottom: "1.5rem",
                lineHeight: 1.6,
              }}
            >
              {globalSearchCount > 0
                ? `${globalSearchCount} modèle${globalSearchCount > 1 ? "s correspondent" : " correspond"} à « ${searchQuery} » dans les autres formats.`
                : "Aucun modèle dans cette sélection pour le moment."}
            </p>
            {globalSearchCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("tous");
                  setSelectedFormat("all");
                  setSelectedEvent("all");
                  syncUrlParams("tous", "all");
                }}
                className="btn-lux cursor-pointer"
                style={{ padding: "0.85rem 1.75rem", fontSize: "0.76rem" }}
              >
                Voir les {globalSearchCount} résultats dans toute la collection
              </button>
            ) : (
              <button
                type="button"
                onClick={resetAllFilters}
                className="btn-lux cursor-pointer"
                style={{ padding: "0.85rem 1.75rem", fontSize: "0.76rem" }}
              >
                Voir toute la collection ({siteModels.length})
              </button>
            )}
          </div>
        )}

        {/* 5. CTA FINAL SOBRE VELOURS & OR */}
        <div
          className="text-center"
          style={{
            marginTop: "clamp(3.5rem, 7vw, 5.5rem)",
            backgroundColor: "#150d07",
            backgroundImage:
              "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(212, 175, 55, 0.18), transparent 70%), linear-gradient(160deg, #24170d 0%, #150d07 60%, #1d120a 100%)",
            border: "1px solid rgba(201, 164, 94, 0.32)",
            borderRadius: "2rem",
            padding: "clamp(2.75rem, 6vw, 4.5rem) clamp(1.5rem, 4vw, 3rem)",
          }}
        >
          <h2
            className="font-serif"
            style={{
              color: "#fbf3e4",
              fontSize: "clamp(1.85rem, 4.5vw, 3rem)",
              lineHeight: 1.12,
              marginBottom: "1.75rem",
            }}
          >
            Prêt à créer votre <span className="italic text-gold-foil font-normal">invitation</span> ?
          </h2>
          <Link
            href={
              selectedCategory === "voeux"
                ? "/create?category=voeux"
                : selectedCategory === "mots_doux"
                  ? "/create?category=mots_doux"
                  : selectedCategory === "couple"
                    ? "/create?category=couple"
                    : selectedFormat === "statique"
                      ? "/create?format=statique"
                      : selectedFormat === "animée"
                        ? "/create?format=animée"
                        : "/create"
            }
            className="btn-gold-foil group"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.7rem",
              padding: "1rem 2.2rem",
              borderRadius: "9999px",
              background: "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 48%, #d4af57 100%)",
              color: "#170f09",
              fontSize: "0.78rem",
              fontWeight: 700,
              letterSpacing: "0.15em",
              textTransform: "uppercase",
              boxShadow: "0 14px 32px -10px rgba(212, 175, 55, 0.5)",
            }}
          >
            <span>Commencer</span>
            <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function InvitationsClientPage(props: InvitationsClientPageProps) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fbf6ee]" />}>
      <InvitationsClientPageInner {...props} />
    </Suspense>
  );
}
