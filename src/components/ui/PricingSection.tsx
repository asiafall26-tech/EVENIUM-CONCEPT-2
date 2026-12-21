import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";
import type { KindPriceSummary } from "@/lib/modelPricing";

export interface PricingSectionSummaries {
  carte?: KindPriceSummary;
  animée?: KindPriceSummary;
  mot_doux?: KindPriceSummary;
  voeu?: KindPriceSummary;
  couple?: KindPriceSummary;
}

export default function PricingSection({ summaries }: { summaries?: PricingSectionSummaries }) {
  /* Les montants reflètent automatiquement les tarifs configurés par modèle dans l'admin. */
  const PLANS = [
    {
      name: "Carte statique",
      price: summaries?.carte?.displayNumber ?? "2 000",
      isFrom: summaries?.carte?.isFromPrice ?? false,
      tagline: "L'essentiel, avec élégance",
      features: ["Carte digitale HD", "Réponses des invités", "Partage WhatsApp"],
      href: "/create?format=statique",
      featured: false,
    },
    {
      name: "Invitation animée",
      price: summaries?.animée?.displayNumber ?? "14 000",
      isFrom: summaries?.animée?.isFromPrice ?? false,
      tagline: "L'émotion dès l'ouverture",
      features: ["Vidéo d'ouverture", "Musique au choix", "Photos & programme", "Réponses des invités"],
      href: "/create?format=animée",
      featured: true,
    },
  ];

  const EXTRAS = [
    { name: "Mot doux", price: summaries?.mot_doux?.shortLabel ?? "1 500 F", href: "/create?category=mots_doux" },
    { name: "Vœux", price: summaries?.voeu?.shortLabel ?? "1 500 F", href: "/create?category=voeux" },
    { name: "Couple", price: summaries?.couple?.shortLabel ?? "5 000 F", href: "/create?category=couple" },
  ];
  return (
    <section id="tarifs" style={{ backgroundColor: "#fbf6ee", padding: "clamp(4rem, 7vw, 6rem) clamp(1.25rem, 4vw, 2.5rem)" }}>
      <div className="max-w-4xl mx-auto">
        <SectionHeading
          eyebrow="Tarifs"
          title={
            <>
              Un seul <span className="font-script text-gold-foil font-normal" style={{ fontSize: "1.3em" }}>paiement</span>
            </>
          }
          lead="Sans abonnement. Votre invitation vous appartient."
        />

        <Reveal className="grid grid-cols-1 sm:grid-cols-2 items-stretch" style={{ gap: "clamp(1rem, 2.5vw, 1.6rem)" }}>
          {PLANS.map((p) => {
            const dark = p.featured;
            return (
              <div
                key={p.name}
                className={`relative flex flex-col ${dark ? "order-first sm:order-none" : ""}`}
                style={{
                  padding: "clamp(1.75rem, 3.5vw, 2.4rem)",
                  borderRadius: "1.75rem",
                  border: dark ? "1px solid rgba(201, 164, 94, 0.45)" : "1px solid #eadfcb",
                  background: dark
                    ? "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(212, 175, 55, 0.2), transparent 70%), linear-gradient(160deg, #24170d 0%, #150d07 70%)"
                    : "#ffffff",
                  color: dark ? "#fbf3e4" : "#1d120a",
                  boxShadow: dark ? "0 30px 60px -30px rgba(21, 13, 7, 0.65)" : "0 18px 40px -28px rgba(143, 111, 51, 0.35)",
                }}
              >
                {dark && (
                  <span
                    className="absolute uppercase"
                    style={{ top: "1.4rem", right: "1.4rem", fontSize: "0.62rem", fontWeight: 700, letterSpacing: "0.18em", padding: "0.35rem 0.75rem", borderRadius: "9999px", background: "linear-gradient(115deg, #c9a04e, #f3dfaa 50%, #d4af57)", color: "#170f09" }}
                  >
                    Le plus choisi
                  </span>
                )}
                <h3 className="font-serif italic" style={{ fontSize: "1.9rem", lineHeight: 1.1 }}>
                  {p.name}
                </h3>
                <p style={{ marginTop: "0.25rem", fontSize: "0.85rem", color: dark ? "rgba(243, 232, 214, 0.7)" : "#6b5434" }}>{p.tagline}</p>

                <p className="flex items-baseline flex-wrap" style={{ gap: "0.4rem", marginTop: "1.4rem" }}>
                  {p.isFrom && (
                    <span style={{ fontSize: "0.85rem", color: dark ? "rgba(243, 232, 214, 0.72)" : "#6b5434" }}>
                      Dès
                    </span>
                  )}
                  <span className={`font-serif ${dark ? "text-gold-foil" : ""}`} style={{ fontSize: "clamp(2.8rem, 6vw, 3.4rem)", lineHeight: 1, fontWeight: 500 }}>
                    {p.price}
                  </span>
                  <span style={{ fontSize: "0.85rem", color: dark ? "rgba(243, 232, 214, 0.7)" : "#6b5434" }}>F CFA</span>
                </p>

                <ul className="flex flex-col" style={{ gap: "0.7rem", margin: "1.5rem 0 1.9rem", paddingTop: "1.4rem", borderTop: dark ? "1px solid rgba(212, 175, 55, 0.2)" : "1px solid #efe4d2" }}>
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center" style={{ gap: "0.65rem", fontSize: "0.95rem" }}>
                      <Check size={16} strokeWidth={2} style={{ color: "#c9a45e" }} className="shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={p.href}
                  className={`${dark ? "" : "btn-lux"} group mt-auto w-full inline-flex items-center justify-center gap-2 rounded-full uppercase`}
                  style={{
                    padding: "1rem 1.5rem",
                    fontSize: "0.76rem",
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    ...(dark ? { background: "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 48%, #d4af57 100%)", color: "#170f09" } : {}),
                  }}
                >
                  <span>Choisir</span>
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            );
          })}
        </Reveal>

        {/* Petites attentions */}
        <Reveal className="text-center" style={{ marginTop: "clamp(2.5rem, 5vw, 3.25rem)" }}>
          <p className="font-serif italic" style={{ fontSize: "1.35rem", color: "#1d120a" }}>
            Les petites attentions
          </p>
          <div className="flex flex-wrap justify-center" style={{ gap: "0.7rem", marginTop: "1rem" }}>
            {EXTRAS.map((x) => (
              <Link
                key={x.name}
                href={x.href}
                className="inline-flex items-center bg-white transition-colors hover:border-[#c9a45e]"
                style={{ gap: "0.6rem", padding: "0.7rem 1.2rem", borderRadius: "9999px", border: "1px solid #eadfcb", fontSize: "0.88rem", color: "#2b2118" }}
              >
                <span>{x.name}</span>
                <span style={{ width: "1px", height: "0.9rem", background: "#e2d4bb" }} />
                <strong style={{ fontWeight: 600, color: "#8f6f33" }}>{x.price}</strong>
              </Link>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
