"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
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

  const featuredModels = featureCoreEvents(showcaseModels).slice(0, SHOWCASE_SIZE);
  const rowRef = useRef<HTMLDivElement>(null);
  const scrollBy = (dir: 1 | -1) => {
    const el = rowRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <section style={{ backgroundColor: "#ffffff", padding: "clamp(4.5rem, 8vw, 7rem) 0" }}>
      <div className="max-w-7xl mx-auto w-full">
        <div style={{ padding: "0 clamp(1.25rem, 4vw, 2.5rem)" }}>
          <SectionHeading
            eyebrow="Collection"
            title={
              <>
                Nos <span className="font-script text-gold-foil font-normal" style={{ fontSize: "1.3em" }}>modèles</span>
              </>
            }
          />
        </div>

        {featuredModels.length > 0 && (
          <div className="relative">
            {/* Défilement horizontal : portraits en arche */}
            <div
              ref={rowRef}
              className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory"
              style={{ gap: "clamp(1rem, 2.2vw, 1.75rem)", padding: "0.5rem clamp(1.25rem, 4vw, 2.5rem) 1rem", scrollPaddingLeft: "clamp(1.25rem, 4vw, 2.5rem)" }}
            >
              {featuredModels.map((model, i) => (
                <Link
                  key={model.id}
                  href={previewHref(model)}
                  className="group snap-start shrink-0 flex flex-col items-center text-center"
                  style={{ width: "clamp(13.5rem, 62vw, 17.5rem)" }}
                >
                  <span
                    className="relative block w-full overflow-hidden"
                    style={{
                      aspectRatio: "3 / 4.2",
                      borderRadius: "999px 999px 1.25rem 1.25rem",
                      boxShadow: "0 24px 45px -28px rgba(43, 33, 24, 0.55)",
                      outline: "1px solid rgba(184, 146, 74, 0.35)",
                      outlineOffset: "5px",
                    }}
                  >
                    <Image
                      src={model.thumbnail}
                      alt={`Modèle ${model.name}`}
                      fill
                      sizes="(min-width: 1024px) 18rem, 62vw"
                      priority={i < 2}
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    <span
                      className="absolute inset-x-0 bottom-0 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                      style={{ padding: "1.1rem", background: "linear-gradient(0deg, rgba(21,13,7,0.55), transparent)" }}
                    >
                      <span className="uppercase" style={{ fontSize: "0.7rem", fontWeight: 600, letterSpacing: "0.2em", color: "#fbf3e4" }}>
                        Voir le modèle
                      </span>
                    </span>
                  </span>
                  <span className="uppercase" style={{ marginTop: "1.35rem", fontSize: "0.72rem", fontWeight: 600, letterSpacing: "0.22em", color: "#8f6f33" }}>
                    {model.category}
                  </span>
                  <span className="font-serif italic" style={{ marginTop: "0.3rem", fontSize: "1.35rem", lineHeight: 1.25, color: "#1d120a" }}>
                    {model.name}
                  </span>
                </Link>
              ))}
            </div>

            {/* Flèches (ordinateur) */}
            {featuredModels.length > 3 && (
              <div className="hidden md:flex justify-center" style={{ gap: "0.75rem", marginTop: "1.25rem" }}>
                {([-1, 1] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => scrollBy(d)}
                    aria-label={d < 0 ? "Modèles précédents" : "Modèles suivants"}
                    className="flex items-center justify-center rounded-full transition-colors hover:bg-[#1d120a] hover:text-[#f0d999] cursor-pointer"
                    style={{ width: "2.9rem", height: "2.9rem", border: "1px solid #d9c9ad", color: "#1d120a" }}
                  >
                    {d < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="text-center" style={{ marginTop: "clamp(2.25rem, 4vw, 3rem)" }}>
          <Link href="/invitations" className="btn-lux group" style={{ padding: "1.18rem 2.6rem", fontSize: "0.82rem" }}>
            <span>Voir toute la collection</span>
            <ArrowRight size={17} strokeWidth={1.75} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}
