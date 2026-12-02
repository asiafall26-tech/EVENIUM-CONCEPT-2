"use client";

import { mockInvitationModels, defaultClassification } from "@/data/mock/invitations";
import { ArrowRight, Search, X, RotateCcw } from "lucide-react";
import Link from "next/link";
import ModelCard from "@/components/landing/ModelCard";
import { useEffect, useState, useMemo } from "react";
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

interface InvitationsClientPageProps {
  initialRows?: Record<string, ModelDefaultRow>;
  initialCustoms?: CustomModelRow[];
  initialCategories?: ServiceCategory[];
}

export default function InvitationsClientPage({
  initialRows = {},
  initialCustoms = [],
  initialCategories = FALLBACK_CATEGORIES,
}: InvitationsClientPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("tous");
  const [selectedFormat, setSelectedFormat] = useState<InvitationFormatFilter>("all");
  const [selectedEvent, setSelectedEvent] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categories, setCategories] = useState<ServiceCategory[]>(initialCategories);
  const [rows, setRows] = useState<Record<string, ModelDefaultRow>>(initialRows);
  const [customs, setCustoms] = useState<CustomModelRow[]>(initialCustoms);

  // Initialisation avec la catégorie / événement de l'URL
  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const fromUrl = sp.get("cat") || sp.get("category");
      const fromEvent = sp.get("event") || sp.get("evt");
      if (fromEvent) setSelectedEvent(fromEvent);
      if (fromUrl) {
        const normalized = fromUrl.toLowerCase();
        setSelectedCategory(normalized);
        try {
          sessionStorage.setItem("evenium:last_category", normalized);
        } catch { }
      }
    }
  }, []);

  const handleSelectCategory = (catSlug: string) => {
    const slug = catSlug.toLowerCase();
    setSelectedCategory(slug);
    setSelectedFormat("all");
    setSelectedEvent("all");
    setSearchQuery("");
    if (typeof window !== "undefined") {
      try {
        if (slug === "tous" || slug === "all") {
          sessionStorage.removeItem("evenium:last_category");
          window.history.replaceState(null, "", window.location.pathname);
        } else {
          sessionStorage.setItem("evenium:last_category", slug);
          window.history.replaceState(null, "", `${window.location.pathname}?cat=${encodeURIComponent(slug)}`);
        }
      } catch { }
    }
  };

  // Synchronisation temps réel
  useEffect(() => {
    const supabase = createClient();
    const reload = async (force = false) => {
      if (force) {
        invalidateModelDefaultsCache();
        invalidateCustomModelsCache();
      }
      const [modelRows, customRows, serviceCats] = await Promise.all([
        fetchModelDefaults(supabase, force),
        fetchCustomModels(supabase, { publishedOnly: true, force }),
        fetchServiceCategories(supabase, force),
      ]);
      setRows(modelRows);
      setCustoms(customRows);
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
        };
      });

    const imported = customs
      .filter((m) => m.status === "published" && !isExcluded(m.slug))
      .map((m) => {
        const mockMatch = mockInvitationModels.find(
          (b) => b.id === `invit-${m.slug}` || b.liveUrl?.includes(m.slug)
        );
        return {
          id: customModelId(m.slug),
          name: m.name,
          type: m.invitation_type,
          category: (m.event_types?.[0] ?? mockMatch?.category ?? "Mariage") as (typeof mockInvitationModels)[number]["category"],
          events: Array.isArray(m.event_types) && m.event_types.length > 0 ? m.event_types : (mockMatch?.events || []),
          thumbnail: m.cover_url || mockMatch?.thumbnail || "/invit-velours-cover.jpg",
          isPremium: true,
          description: mockMatch?.description || "Création exclusive Evenium, personnalisable de A à Z.",
          liveUrl: customModelUrl(m),
        };
      });

    const seenSlugs = new Set(imported.map((m) => m.id.replace(/^custom:/, "")));
    const filteredBuiltIn = builtIn.filter((m) => {
      const slug = m.id.replace(/^invit-/, "");
      return !seenSlugs.has(slug);
    });

    return [...imported, ...filteredBuiltIn];
  }, [rows, customs]);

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

  // Formats disponibles : on n'affiche le sélecteur Animé/Carte que si les 2 existent réellement
  const formatCounts = useMemo(() => {
    const base =
      selectedCategory === "tous" || selectedCategory === "all"
        ? siteModels
        : siteModels.filter((m) => modelMatchesCategory(m, selectedCategory));
    return {
      all: base.length,
      animee: base.filter((m) => modelMatchesFormat(m, "animée")).length,
      statique: base.filter((m) => modelMatchesFormat(m, "statique")).length,
    };
  }, [siteModels, selectedCategory]);

  const showFormatSwitch =
    (selectedCategory === "invitations" ||
      selectedCategory === "evenementielles" ||
      selectedCategory === "tous") &&
    formatCounts.animee > 0 &&
    formatCounts.statique > 0;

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

  // Liste finale filtrée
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
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.description || "").toLowerCase().includes(q) ||
          (m.category || "").toLowerCase().includes(q) ||
          (m.events || []).some((e) => e.toLowerCase().includes(q))
      );
    }
    return list;
  }, [siteModels, selectedCategory, selectedFormat, selectedEvent, searchQuery, showFormatSwitch]);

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
                    padding: "0.85rem 0.25rem",
                    fontSize: "0.88rem",
                    fontWeight: isActive ? 600 : 500,
                    color: isActive ? "#1d120a" : "#7c6f60",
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

        {/* 3. BARRE DE FILTRES UNIFIÉE & SIMPLE (Événements + Recherche + Format si pertinent) */}
        <div
          className="flex flex-col md:flex-row md:items-center md:justify-between"
          style={{
            gap: "1rem",
            marginBottom: "clamp(1.75rem, 3.5vw, 2.5rem)",
          }}
        >
          {/* Filtres par événement (sans emojis, épurés) */}
          <div
            className="flex items-center overflow-x-auto no-scrollbar"
            style={{ gap: "0.5rem", padding: "0.15rem 0" }}
          >
            <button
              type="button"
              onClick={() => setSelectedEvent("all")}
              className="shrink-0 whitespace-nowrap rounded-full transition-all cursor-pointer"
              style={{
                padding: "0.5rem 1rem",
                fontSize: "0.78rem",
                fontWeight: 600,
                backgroundColor: selectedEvent === "all" ? "#1d120a" : "#ffffff",
                color: selectedEvent === "all" ? "#f5dfaa" : "#5a4d3f",
                border: selectedEvent === "all" ? "1px solid #1d120a" : "1px solid #e4d8c4",
              }}
            >
              Tous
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
                    padding: "0.5rem 1rem",
                    fontSize: "0.78rem",
                    fontWeight: isSelected ? 600 : 500,
                    backgroundColor: isSelected ? "#1d120a" : "#ffffff",
                    color: isSelected ? "#f5dfaa" : "#5a4d3f",
                    border: isSelected ? "1px solid #1d120a" : "1px solid #e4d8c4",
                  }}
                >
                  <span>{evt.name}</span>
                  {isSelected && <X size={12} />}
                </button>
              );
            })}
          </div>

          {/* Droite : format (si 2 formats existent) + recherche discrète */}
          <div className="flex items-center flex-wrap sm:flex-nowrap" style={{ gap: "0.65rem" }}>
            {showFormatSwitch && (
              <div
                className="inline-flex rounded-full shrink-0"
                style={{
                  backgroundColor: "#f3eadb",
                  border: "1px solid #e4d8c4",
                  padding: "0.2rem",
                }}
              >
                {(
                  [
                    { id: "all", label: "Tous" },
                    { id: "animée", label: "Animées" },
                    { id: "statique", label: "Cartes" },
                  ] as const
                ).map((f) => {
                  const active = selectedFormat === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFormat(f.id)}
                      className="rounded-full transition-all cursor-pointer"
                      style={{
                        padding: "0.35rem 0.8rem",
                        fontSize: "0.74rem",
                        fontWeight: 600,
                        backgroundColor: active ? "#ffffff" : "transparent",
                        color: active ? "#1d120a" : "#6f6253",
                        boxShadow: active ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="relative flex-1 sm:flex-none" style={{ minWidth: "210px" }}>
              <Search
                size={14}
                style={{
                  position: "absolute",
                  left: "0.9rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#9a8c7b",
                }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher…"
                className="w-full rounded-full focus:outline-none transition-all"
                style={{
                  padding: "0.52rem 2rem 0.52rem 2.3rem",
                  fontSize: "0.8rem",
                  backgroundColor: "#ffffff",
                  border: "1px solid #e4d8c4",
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
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Barre de compteur discrète */}
        <div
          className="flex items-center justify-between"
          style={{ marginBottom: "1.25rem", fontSize: "0.78rem", color: "#7a6c5d" }}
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
                  ? "grid grid-cols-1 sm:grid-cols-2 mx-auto"
                  : filteredModels.length === 3
                    ? "grid grid-cols-1 sm:grid-cols-3 mx-auto"
                    : "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
            }
            style={{
              maxWidth:
                filteredModels.length === 1
                  ? "380px"
                  : filteredModels.length === 2
                    ? "780px"
                    : filteredModels.length === 3
                      ? "1080px"
                      : "100%",
              gap: "clamp(1.15rem, 2.5vw, 1.85rem)",
            }}
          >
            {filteredModels.map((model) => (
              <ModelCard
                key={model.id}
                href={previewHref(model, selectedCategory)}
                name={model.name}
                image={model.thumbnail}
                kind={model.type as "animée" | "carte" | "voeu" | "mot_doux" | "couple"}
                eyebrow={model.category || "Evenium"}
                sizes={
                  filteredModels.length <= 2
                    ? "(min-width: 640px) 380px, 90vw"
                    : "(min-width: 1024px) 24vw, (min-width: 768px) 32vw, 48vw"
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
              Bientôt disponible
            </h2>
            <p
              style={{
                fontSize: "0.9rem",
                color: "#6b5d4f",
                marginBottom: "1.5rem",
                lineHeight: 1.6,
              }}
            >
              Aucun modèle dans cette sélection pour le moment.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="btn-lux cursor-pointer"
              style={{ padding: "0.85rem 1.75rem", fontSize: "0.76rem" }}
            >
              Voir toute la collection ({siteModels.length})
            </button>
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
            href="/create"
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
