"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import ModelCard from "@/components/landing/ModelCard";
import { ArrowRight, Eye } from "lucide-react";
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
import { SERVICE_EVENT_FILTERS } from "@/lib/eventTypes";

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
        if (cats && cats.length > 0) setCategories(cats);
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

  // Catégories réellement peuplées (évite les onglets vides encombrants sur la vitrine d'accueil)
  const populatedCategories = useMemo(() => {
    const active = categories.filter((c) =>
      showcaseModels.some((m) => modelMatchesCategory(m, c.slug))
    );
    return active.length > 0 ? active : categories;
  }, [categories, showcaseModels]);

  // Événements réellement disponibles pour la catégorie active
  const homeAvailableEvents = useMemo(() => {
    const base = showcaseModels.filter((m) => modelMatchesCategory(m, selectedCategory));
    const list: string[] = [];
    for (const evt of SERVICE_EVENT_FILTERS) {
      if (base.some((m) => modelMatchesEvent(m, evt))) {
        list.push(evt);
      }
    }
    return list;
  }, [showcaseModels, selectedCategory]);

  // Modèles affichés
  const displayedModels = useMemo(() => {
    let list = showcaseModels.filter((m) => modelMatchesCategory(m, selectedCategory));
    if (selectedEvent !== "all") {
      list = list.filter((m) => modelMatchesEvent(m, selectedEvent));
    }
    return list.slice(0, 8);
  }, [showcaseModels, selectedCategory, selectedEvent]);

  return (
    <section
      style={{
        backgroundColor: "#ffffff",
        padding: "clamp(4rem, 7vw, 6.5rem) clamp(1.15rem, 4vw, 2.5rem)",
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
          className="mb-8 md:mb-12"
        />

        {/* Onglets catégories sobres (affichés uniquement si plusieurs catégories ont des modèles) */}
        {populatedCategories.length > 1 && (
          <div
            style={{
              borderBottom: "1px solid #ece2d2",
              marginBottom: "1.5rem",
            }}
          >
            <div
              className="flex items-center justify-center overflow-x-auto no-scrollbar"
              style={{ gap: "clamp(1.25rem, 3.5vw, 2.5rem)" }}
            >
              {populatedCategories.map((cat) => {
                const isSelected = selectedCategory === cat.slug;
                return (
                  <button
                    key={cat.id || cat.slug}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.slug);
                      setSelectedEvent("all");
                    }}
                    className="shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                    style={{
                      padding: "0.75rem 0.25rem",
                      fontSize: "0.88rem",
                      fontWeight: isSelected ? 600 : 500,
                      color: isSelected ? "#1d120a" : "#7c6f60",
                      borderBottom: isSelected ? "2px solid #b8924a" : "2px solid transparent",
                      marginBottom: "-1px",
                    }}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Filtre par type d'événement — 1 seule rangée sobre, sans emojis */}
        {homeAvailableEvents.length > 1 && (
          <div
            className="flex items-center justify-start sm:justify-center overflow-x-auto no-scrollbar"
            style={{
              gap: "0.55rem",
              marginBottom: "clamp(1.75rem, 3.5vw, 2.5rem)",
              padding: "0.15rem 0",
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedEvent("all")}
              className="shrink-0 whitespace-nowrap rounded-full transition-all cursor-pointer"
              style={{
                padding: "0.52rem 1.1rem",
                fontSize: "0.78rem",
                fontWeight: 600,
                backgroundColor: selectedEvent === "all" ? "#1d120a" : "#fbf7f0",
                color: selectedEvent === "all" ? "#f5dfaa" : "#5a4d3f",
                border: selectedEvent === "all" ? "1px solid #1d120a" : "1px solid #e4d8c4",
              }}
            >
              Tous
            </button>
            {homeAvailableEvents.map((evt) => {
              const isSelected = selectedEvent.toLowerCase() === evt.toLowerCase();
              return (
                <button
                  key={evt}
                  type="button"
                  onClick={() => setSelectedEvent(isSelected ? "all" : evt)}
                  className="shrink-0 whitespace-nowrap rounded-full transition-all cursor-pointer"
                  style={{
                    padding: "0.52rem 1.1rem",
                    fontSize: "0.78rem",
                    fontWeight: isSelected ? 600 : 500,
                    backgroundColor: isSelected ? "#1d120a" : "#fbf7f0",
                    color: isSelected ? "#f5dfaa" : "#5a4d3f",
                    border: isSelected ? "1px solid #1d120a" : "1px solid #e4d8c4",
                  }}
                >
                  {evt}
                </button>
              );
            })}
          </div>
        )}

        {displayedModels.length === 0 ? (
          <div
            className="text-center max-w-lg mx-auto"
            style={{
              backgroundColor: "#fbf8f3",
              borderRadius: "1.75rem",
              border: "1px solid #e4d8c4",
              padding: "2.5rem 1.75rem",
              marginBottom: "2.5rem",
            }}
          >
            <p className="font-serif" style={{ fontSize: "1.25rem", color: "#1d120a", marginBottom: "0.85rem" }}>
              Nouveaux modèles bientôt disponibles.
            </p>
            <Link
              href="/invitations"
              className="inline-flex items-center gap-2 hover:underline"
              style={{ fontSize: "0.8rem", fontWeight: 600, color: "#8f6f33" }}
            >
              <Eye size={14} /> Voir tous les modèles
            </Link>
          </div>
        ) : (
          <Reveal
            className={
              displayedModels.length >= 3
                ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                : "flex flex-wrap justify-center"
            }
            style={{
              gap: "clamp(0.9rem, 2.2vw, 1.5rem)",
              marginBottom: "clamp(2.25rem, 4.5vw, 3.25rem)",
            }}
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
            href="/invitations"
            className="btn-lux group"
            style={{
              padding: "1rem 2.25rem",
              fontSize: "0.78rem",
            }}
          >
            <span>Voir toute la collection</span>
            <ArrowRight
              size={16}
              strokeWidth={1.75}
              className="text-[#f0d999] transition-transform group-hover:translate-x-1"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
