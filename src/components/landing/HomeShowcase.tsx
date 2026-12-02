"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import ModelCard from "@/components/landing/ModelCard";
import { ArrowRight, Sparkles, Heart, Calendar, Eye } from "lucide-react";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";
import type { InvitationModel } from "@/data/mock/invitations";
import { createClient } from "@/utils/supabase/client";
import { fetchModelDefaults, invalidateModelDefaultsCache } from "@/lib/modelDefaults";
import { fetchCustomModels, invalidateCustomModelsCache } from "@/lib/customModels";
import { buildShowcase } from "@/lib/showcase";
import { previewHref } from "@/lib/modelPreview";
import { subscribeToSync } from "@/lib/syncService";
import {
  fetchServiceCategories,
  modelMatchesCategory,
  modelMatchesEvent,
  type ServiceCategory,
  FALLBACK_CATEGORIES,
} from "@/lib/serviceCategories";
import { SERVICE_EVENT_FILTERS, EVENT_TYPE_ICONS } from "@/lib/eventTypes";

interface HomeShowcaseProps {
  initialModels: InvitationModel[];
}

export default function HomeShowcase({ initialModels }: HomeShowcaseProps) {
  const [showcaseModels, setShowcaseModels] = useState<InvitationModel[]>(initialModels);
  const [categories, setCategories] = useState<ServiceCategory[]>(FALLBACK_CATEGORIES);
  const [selectedCategory, setSelectedCategory] = useState<string>("invitations");
  const [selectedEvent, setSelectedEvent] = useState<string>("all");

  useEffect(() => {
    const supabase = createClient();

    const reload = async (force = false) => {
      try {
        if (force) {
          invalidateModelDefaultsCache();
          invalidateCustomModelsCache();
        }
        const [rows, customs, cats] = await Promise.all([
          fetchModelDefaults(supabase, force),
          fetchCustomModels(supabase, { publishedOnly: true, force }),
          fetchServiceCategories(supabase, force),
        ]);
        const ordered = buildShowcase(rows, customs);
        setShowcaseModels(ordered);
        if (cats && cats.length > 0) {
          setCategories(cats);
        }
      } catch (err) {
        console.error("Erreur lors de l'actualisation des modèles vitrine :", err);
      }
    };

    reload();

    const unsubSync = subscribeToSync("models", () => reload(true));
    const unsubCats = subscribeToSync("categories", () => reload(true));

    const channel = supabase
      .channel("home_showcase_models_realtime")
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
      unsubSync();
      unsubCats();
      supabase.removeChannel(channel);
    };
  }, []);

  // Événements réellement disponibles dans la vitrine d'accueil pour la catégorie active
  const homeAvailableEvents = useMemo(() => {
    const base = showcaseModels.filter((m) => modelMatchesCategory(m, selectedCategory));
    const counts: Record<string, number> = {};
    for (const evt of SERVICE_EVENT_FILTERS) {
      const c = base.filter((m) => modelMatchesEvent(m, evt)).length;
      if (c > 0) counts[evt] = c;
    }
    return Object.keys(counts).map((name) => ({
      name,
      count: counts[name],
      icon: EVENT_TYPE_ICONS[name as keyof typeof EVENT_TYPE_ICONS] || "🎉",
    }));
  }, [showcaseModels, selectedCategory]);

  // Filtrage strict par catégorie et par événement sélectionné
  const displayedModels = useMemo(() => {
    let list = showcaseModels.filter((m) => modelMatchesCategory(m, selectedCategory));
    if (selectedEvent !== "all" && selectedEvent !== "Tous" && selectedEvent !== "tous") {
      list = list.filter((m) => modelMatchesEvent(m, selectedEvent));
    }
    return list.slice(0, 8);
  }, [showcaseModels, selectedCategory, selectedEvent]);

  const activeCategory = categories.find((c) => c.slug === selectedCategory) || categories[0];

  const getCategoryIcon = (slug: string) => {
    if (slug === "invitations" || slug === "evenementielles") return <span className="text-sm">🎉</span>;
    if (slug === "voeux" || slug === "celebrations") return <span className="text-sm">🎁</span>;
    if (slug === "mots_doux") return <span className="text-sm">💌</span>;
    if (slug === "couple") return <span className="text-sm">❤️</span>;
    return <span className="text-sm">✨</span>;
  };

  return (
    <section
      className="py-24 sm:py-32 px-5 sm:px-8 lg:px-10 bg-white"
      style={{
        backgroundColor: "#ffffff",
        padding: "clamp(4rem, 7vw, 6.25rem) clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      <div className="max-w-7xl mx-auto">
        <SectionHeading
          eyebrow="Collection"
          title={
            <>
              Nos <span className="italic text-gold-foil font-normal">Modèles</span>
            </>
          }
          className="mb-10 md:mb-14"
        />

        {/* Sélecteur des catégories épuré */}
        <div className="flex justify-center mb-6 sm:mb-8">
          <div className="bg-[#fbf8f3] border border-[#e4d8c4] p-1.5 rounded-2xl sm:rounded-full inline-flex flex-wrap justify-center gap-1.5 shadow-2xs max-w-full">
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.id || cat.slug}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.slug);
                    setSelectedEvent("all");
                  }}
                  className={`px-4 sm:px-6 py-2.5 rounded-xl sm:rounded-full text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${isSelected
                      ? "bg-[#1f150e] text-[#f5dfaa] shadow-xs"
                      : "text-neutral-700 hover:text-neutral-900 hover:bg-white/80"
                    }`}
                  style={
                    isSelected
                      ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                      : undefined
                  }
                >
                  {getCategoryIcon(cat.slug)}
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filtre par événement */}
        {homeAvailableEvents.length > 0 && (
          <div className="flex justify-center -mt-1 mb-10 max-w-5xl mx-auto px-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1.5 px-2.5 bg-[#fbf8f3] rounded-full border border-[#e4d8c4] scroll-smooth max-w-full">
              <button
                type="button"
                onClick={() => setSelectedEvent("all")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${selectedEvent === "all"
                    ? "bg-neutral-900 text-[#f5dfaa] shadow-xs"
                    : "text-neutral-600 hover:text-neutral-900"
                  }`}
              >
                Tous
              </button>
              {homeAvailableEvents.map((evt) => {
                const isSelected = selectedEvent.toLowerCase() === evt.name.toLowerCase();
                return (
                  <button
                    key={evt.name}
                    type="button"
                    onClick={() => setSelectedEvent(isSelected ? "all" : evt.name)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${isSelected
                        ? "bg-neutral-900 text-[#f5dfaa] font-semibold shadow-xs"
                        : "text-neutral-600 hover:text-neutral-900 hover:bg-white/70"
                      }`}
                  >
                    <span>{evt.icon}</span>
                    <span>{evt.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {displayedModels.length === 0 ? (
          <div className="text-center py-14 text-neutral-500 bg-[#fbf8f3] rounded-3xl border border-[#e4d8c4] max-w-lg mx-auto p-8 mb-12">
            <p className="font-serif text-xl text-neutral-800 mb-4">Nouveaux modèles bientôt disponibles.</p>
            <Link
              href="/invitations?cat=tous"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#8f6f33] hover:underline"
            >
              <Eye size={14} /> Voir tous les modèles
            </Link>
          </div>
        ) : (
          <Reveal
            className={
              displayedModels.length >= 3
                ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 mb-12"
                : "flex flex-wrap justify-center gap-4 sm:gap-6 mb-12"
            }
          >
            {displayedModels.map((model) => (
              <ModelCard
                key={model.id}
                href={previewHref(model, selectedCategory)}
                name={model.name}
                image={model.thumbnail}
                kind={model.type}
                eyebrow={model.category}
                sizes="(min-width: 1024px) 24vw, (min-width: 768px) 32vw, 48vw"
                className={
                  displayedModels.length >= 3
                    ? "w-full"
                    : "w-[calc(50%-0.5rem)] sm:w-64 md:w-72"
                }
              />
            ))}
          </Reveal>
        )}

        <div className="text-center">
          <Link
            href={`/invitations?cat=${selectedCategory}`}
            className="btn-lux px-9 py-4 text-xs sm:text-sm group"
          >
            <span>Voir tous les modèles</span>
            <ArrowRight size={16} strokeWidth={1.75} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}
