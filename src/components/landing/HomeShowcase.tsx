"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ModelCard from "@/components/landing/ModelCard";
import { ArrowRight } from "lucide-react";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";
import type { InvitationModel } from "@/data/mock/invitations";
import { createClient } from "@/utils/supabase/client";
import { fetchModelDefaults, invalidateModelDefaultsCache } from "@/lib/modelDefaults";
import { fetchCustomModels, invalidateCustomModelsCache } from "@/lib/customModels";
import { buildShowcase, featureCoreEvents, SHOWCASE_SIZE } from "@/lib/showcase";
import { previewHref } from "@/lib/modelPreview";
import { subscribeToSync } from "@/lib/syncService";

interface HomeShowcaseProps {
  initialModels: InvitationModel[];
}

export default function HomeShowcase({ initialModels }: HomeShowcaseProps) {
  const [showcaseModels, setShowcaseModels] = useState<InvitationModel[]>(initialModels);

  useEffect(() => {
    const supabase = createClient();

    const reload = async (force = false) => {
      try {
        if (force) {
          invalidateModelDefaultsCache();
          invalidateCustomModelsCache();
        }
        const [rows, customs] = await Promise.all([
          fetchModelDefaults(supabase, force),
          fetchCustomModels(supabase, { publishedOnly: true, force }),
        ]);
        setShowcaseModels(buildShowcase(rows, customs));
      } catch (err) {
        console.error("Erreur lors de l'actualisation des modèles vitrine :", err);
      }
    };

    reload(true);

    const unsubSync = subscribeToSync("models", () => reload(true));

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
      supabase.removeChannel(channel);
    };
  }, []);

  // Vitrine d'accueil volontairement limitée à 4 modèles, sans filtres
  const featuredModels = featureCoreEvents(showcaseModels).slice(0, SHOWCASE_SIZE);
  const count = featuredModels.length;

  const gridClass =
    count === 1
      ? "grid grid-cols-1 mx-auto"
      : count === 2
        ? "grid grid-cols-1 sm:grid-cols-2 mx-auto"
        : count === 3
          ? "grid grid-cols-1 sm:grid-cols-3 mx-auto"
          : "grid grid-cols-2 lg:grid-cols-4";

  const gridMaxWidth =
    count === 1
      ? "380px"
      : count === 2
        ? "780px"
        : count === 3
          ? "1080px"
          : "100%";

  return (
    <section
      className="flex flex-col justify-center"
      style={{
        backgroundColor: "#ffffff",
        minHeight: "max(680px, 78vh)",
        padding: "clamp(5rem, 9vw, 8rem) clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      <div className="max-w-7xl mx-auto w-full">
        <SectionHeading
          eyebrow="Collection"
          title={
            <>
              Nos <span className="italic text-gold-foil font-normal">Modèles</span>
            </>
          }
        />

        {count > 0 && (
          <Reveal
            className={gridClass}
            style={{
              maxWidth: gridMaxWidth,
              gap: "clamp(1.25rem, 2.5vw, 2rem)",
              marginBottom: "clamp(3rem, 5.5vw, 4.25rem)",
            }}
          >
            {featuredModels.map((model) => (
              <ModelCard
                key={model.id}
                href={previewHref(model)}
                name={model.name}
                image={model.thumbnail}
                kind={model.type}
                eyebrow={model.category}
                sizes={
                  count === 1
                    ? "(min-width: 640px) 380px, 90vw"
                    : count === 2
                      ? "(min-width: 640px) 380px, 90vw"
                      : "(min-width: 1024px) 24vw, 48vw"
                }
                className="w-full"
              />
            ))}
          </Reveal>
        )}

        <div className="text-center">
          <Link
            href="/invitations"
            className="btn-lux group"
            style={{
              padding: "1.18rem 2.6rem",
              fontSize: "0.82rem",
            }}
          >
            <span>Voir toute la collection</span>
            <ArrowRight
              size={17}
              strokeWidth={1.75}
              className="text-[#f0d999] transition-transform group-hover:translate-x-1"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
