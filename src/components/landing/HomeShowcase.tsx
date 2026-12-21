"use client";

import { useEffect, useState } from "react";
import ModelCard from "@/components/landing/ModelCard";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import SectionHeading from "@/components/landing/SectionHeading";
import type { InvitationModel } from "@/data/mock/invitations";
import { createClient } from "@/utils/supabase/client";
import { fetchModelDefaults, invalidateModelDefaultsCache } from "@/lib/modelDefaults";
import { fetchCustomModels, invalidateCustomModelsCache } from "@/lib/customModels";
import { fetchModelPrices, invalidateModelPricesCache } from "@/lib/modelPricing";
import {
  buildShowcase,
  fetchPinnedShowcaseIds,
  invalidatePinnedShowcaseCache,
  resolveFeaturedShowcase,
  SHOWCASE_SIZE,
} from "@/lib/showcase";
import { previewHref } from "@/lib/modelPreview";
import { subscribeToSync } from "@/lib/syncService";

interface HomeShowcaseProps {
  initialModels: InvitationModel[];
  initialPinnedIds?: string[];
}

export default function HomeShowcase({ initialModels, initialPinnedIds = [] }: HomeShowcaseProps) {
  const [featuredModels, setFeaturedModels] = useState<InvitationModel[]>(() =>
    resolveFeaturedShowcase(initialModels, initialPinnedIds, SHOWCASE_SIZE),
  );

  useEffect(() => {
    const supabase = createClient();

    const reload = async (force = false) => {
      try {
        if (force) {
          invalidateModelDefaultsCache();
          invalidateCustomModelsCache();
          invalidatePinnedShowcaseCache();
          invalidateModelPricesCache();
        }
        const [rows, customs, pinned, prices] = await Promise.all([
          fetchModelDefaults(supabase, force),
          fetchCustomModels(supabase, { publishedOnly: true, force }),
          fetchPinnedShowcaseIds(supabase, force),
          fetchModelPrices(supabase, force),
        ]);
        const all = buildShowcase(rows, customs, prices);
        setFeaturedModels(resolveFeaturedShowcase(all, pinned, SHOWCASE_SIZE));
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

  return (
    <section style={{ backgroundColor: "#ffffff", padding: "clamp(4rem, 7vw, 6rem) clamp(1.25rem, 4vw, 2.5rem)" }}>
      <div className="max-w-5xl mx-auto w-full">
        <SectionHeading
          eyebrow="Collection"
          title={
            <>
              Nos <span className="font-script text-gold-foil font-normal" style={{ fontSize: "1.3em" }}>modèles</span>
            </>
          }
        />

        {featuredModels.length > 0 && (
          <div
            className="grid grid-cols-2 md:grid-cols-4 mx-auto"
            style={{ gap: "clamp(1.5rem, 3vw, 2.25rem) clamp(1rem, 2.5vw, 2rem)", maxWidth: featuredModels.length < 4 ? `${featuredModels.length * 15}rem` : undefined }}
          >
            {featuredModels.map((model, i) => (
              <ModelCard
                key={model.id}
                href={previewHref(model)}
                name={model.name}
                image={model.thumbnail}
                kind={model.type}
                priceFcfa={model.priceFcfa}
                eyebrow={model.category}
                priority={i < 2}
                sizes="(min-width: 768px) 14rem, 44vw"
              />
            ))}
          </div>
        )}

        <div className="text-center" style={{ marginTop: "clamp(2.5rem, 5vw, 3.25rem)" }}>
          <Link href="/invitations" className="btn-lux group" style={{ padding: "1.18rem 2.6rem", fontSize: "0.82rem" }}>
            <span>Voir toute la collection</span>
            <ArrowRight size={17} strokeWidth={1.75} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}
