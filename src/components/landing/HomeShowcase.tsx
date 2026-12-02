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
import { buildShowcase, SHOWCASE_SIZE } from "@/lib/showcase";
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
  const featuredModels = showcaseModels.slice(0, SHOWCASE_SIZE);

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
        />

        {featuredModels.length > 0 && (
          <Reveal
            className="grid grid-cols-2 lg:grid-cols-4"
            style={{
              gap: "clamp(0.9rem, 2.2vw, 1.5rem)",
              marginBottom: "clamp(2.25rem, 4.5vw, 3.25rem)",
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
                sizes="(min-width: 1024px) 24vw, 48vw"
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
              padding: "1.05rem 2.35rem",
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
