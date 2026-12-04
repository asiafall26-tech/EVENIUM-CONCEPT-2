import Link from "next/link";
import { ArrowRight, Sparkles, Gift, Heart, Mail } from "lucide-react";
import PricingSection from "@/components/ui/PricingSection";
import HeroEvents from "@/components/landing/HeroEvents";
import MobileModelShowcase from "@/components/landing/MobileModelShowcase";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";
import HomeShowcase from "@/components/landing/HomeShowcase";
import { mockInvitationModels } from "@/data/mock/invitations";
import { createClient } from "@/utils/supabase/server";
import { fetchModelDefaults } from "@/lib/modelDefaults";
import { fetchCustomModels } from "@/lib/customModels";
import { buildShowcase, heroBubbles } from "@/lib/showcase";
import AfterSendSection from "@/components/landing/AfterSendSection";

// Vitrine toujours à jour en temps réel : un modèle désactivé disparaît immédiatement
export const dynamic = "force-dynamic";
export const revalidate = 0;

async function getShowcaseModels() {
  try {
    const supabase = await createClient();
    const [rows, customs] = await Promise.all([
      fetchModelDefaults(supabase, true),
      fetchCustomModels(supabase, { publishedOnly: true, force: true }),
    ]);
    return buildShowcase(rows, customs);
  } catch (e) {
    console.error("Erreur getShowcaseModels:", e);
    return mockInvitationModels.slice(0, 4);
  }
}

const STEPS = [
  { num: "01", title: "Choisissez", text: "votre modèle" },
  { num: "02", title: "Personnalisez", text: "textes, photos, musique" },
  { num: "03", title: "Partagez", text: "sur WhatsApp" },
];

const SERVICES = [
  { icon: Sparkles, title: "Invitations", text: "Mariage, baptême, anniversaire", href: "/invitations" },
  { icon: Gift, title: "Vœux", text: "Une carte qui fait plaisir", href: "/voeux" },
  { icon: Mail, title: "Mots doux", text: "Un message pour une personne", href: "/mots-doux" },
  { icon: Heart, title: "Couple", text: "Un rendez-vous à deux", href: "/couple" },
];

export default async function Home() {
  const showcaseModels = await getShowcaseModels();
  return (
    <main className="flex-1 bg-[#fbf6ee] overflow-x-clip">
      {/* 1. HERO */}
      <HeroEvents bubbles={heroBubbles(showcaseModels)} />

      {/* 2. APERÇU MOBILE EN DIRECT — modèle Loy · Lin & Or */}
      <MobileModelShowcase />

      {/* 3. LA COLLECTION */}
      <HomeShowcase initialModels={showcaseModels} />

      {/* 4. APRÈS L'ENVOI */}
      <AfterSendSection />

      {/* 5. COMMENT ÇA MARCHE — bandeau velours, 3 étapes en une ligne */}
      <section
        className="relative overflow-hidden"
        style={{
          backgroundColor: "#160e08",
          backgroundImage:
            "radial-gradient(ellipse 65% 60% at 50% 0%, rgba(212, 175, 55, 0.16), transparent 70%), linear-gradient(180deg, #21150c 0%, #110b06 100%)",
          color: "#fbf3e4",
          padding: "clamp(3.75rem, 7vw, 5.5rem) clamp(1.25rem, 4vw, 2.5rem)",
        }}
      >
        <div className="max-w-5xl mx-auto">
          <SectionHeading
            dark
            eyebrow="Comment ça marche"
            title={
              <>
                En <span className="font-script text-gold-foil font-normal" style={{ fontSize: "1.3em" }}>3 étapes</span>
              </>
            }
          />
          <Reveal className="grid grid-cols-1 sm:grid-cols-3" style={{ gap: "clamp(1.75rem, 4vw, 3rem)" }}>
            {STEPS.map((s, i) => (
              <div key={s.num} className="relative flex flex-col items-center text-center">
                <span className="font-serif text-gold-foil" style={{ fontSize: "clamp(2.6rem, 5vw, 3.4rem)", lineHeight: 1 }}>
                  {s.num}
                </span>
                <h3 className="font-serif" style={{ marginTop: "0.7rem", fontSize: "1.55rem", color: "#fbf3e4" }}>
                  {s.title}
                </h3>
                <p style={{ marginTop: "0.15rem", fontSize: "0.9rem", color: "rgba(243, 232, 214, 0.75)" }}>{s.text}</p>
                {i < STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="hidden sm:block absolute"
                    style={{ top: "1.6rem", right: "calc(-1 * clamp(1.75rem, 4vw, 3rem) / 2 - 1.5rem)", width: "3rem", height: "1px", background: "linear-gradient(90deg, transparent, #c9a45e, transparent)" }}
                  />
                )}
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 6. NOS SERVICES — quatre portes d'entrée */}
      <section
        id="services"
        style={{ backgroundColor: "#fbf6ee", padding: "clamp(4rem, 7vw, 6rem) clamp(1.25rem, 4vw, 2.5rem)" }}
      >
        <div className="max-w-6xl mx-auto">
          <SectionHeading
            eyebrow="Evenium"
            title={
              <>
                Nos <span className="font-script text-gold-foil font-normal" style={{ fontSize: "1.3em" }}>services</span>
              </>
            }
          />
          <Reveal className="grid grid-cols-2 lg:grid-cols-4" style={{ gap: "clamp(0.85rem, 2vw, 1.4rem)" }}>
            {SERVICES.map((s) => (
              <Link
                key={s.title}
                href={s.href}
                className="group flex flex-col items-center text-center bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_45px_-24px_rgba(143,111,51,0.45)]"
                style={{ padding: "clamp(1.4rem, 3vw, 2rem) 1rem", borderRadius: "1.5rem", border: "1px solid #eadfcb" }}
              >
                <span
                  className="flex items-center justify-center"
                  style={{ width: "3rem", height: "3rem", borderRadius: "9999px", background: "linear-gradient(180deg, #3b2717 0%, #150d07 100%)", color: "#f0d999" }}
                >
                  <s.icon size={19} strokeWidth={1.6} />
                </span>
                <h3 className="font-serif" style={{ marginTop: "0.9rem", fontSize: "1.4rem", color: "#1d120a" }}>
                  {s.title}
                </h3>
                <p style={{ marginTop: "0.2rem", fontSize: "0.82rem", color: "#6b5434" }}>{s.text}</p>
                <ArrowRight size={15} className="mt-3 text-[#b8924a] transition-transform group-hover:translate-x-1" />
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 7. TARIFS */}
      <PricingSection />

      {/* 8. CTA FINAL */}
      <section style={{ backgroundColor: "#f8efe2", padding: "clamp(3.5rem, 6vw, 5rem) clamp(1.25rem, 4vw, 2.5rem)" }}>
        <Reveal className="max-w-5xl mx-auto">
          <div
            className="relative overflow-hidden text-center shadow-2xl"
            style={{
              backgroundColor: "#150d07",
              backgroundImage:
                "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(212, 175, 55, 0.2), transparent 70%), linear-gradient(160deg, #24170d 0%, #150d07 60%, #1d120a 100%)",
              border: "1px solid rgba(201, 164, 94, 0.35)",
              borderRadius: "2rem",
              padding: "clamp(3rem, 6vw, 4.5rem) clamp(1.5rem, 5vw, 3rem)",
            }}
          >
            <h2 className="font-serif italic font-normal" style={{ color: "#fbf3e4", fontSize: "clamp(2rem, 5vw, 3.2rem)", lineHeight: 1.15, marginBottom: "2rem" }}>
              Invitez avec <span className="font-script not-italic text-gold-foil" style={{ fontSize: "1.3em" }}>élégance</span>
            </h2>
            <Link
              href="/create"
              className="btn-gold-foil group"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.75rem",
                padding: "1.05rem 2.35rem",
                borderRadius: "9999px",
                background: "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 48%, #d4af57 100%)",
                color: "#170f09",
                fontSize: "0.8rem",
                fontWeight: 700,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                boxShadow: "0 14px 32px -10px rgba(212, 175, 55, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.55)",
              }}
            >
              <span>Commencer</span>
              <ArrowRight size={17} strokeWidth={2} className="transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
