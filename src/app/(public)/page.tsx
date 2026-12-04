import Link from "next/link";
import { ArrowRight, Sparkles, Users, Gift, Palette, Send } from "lucide-react";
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
  {
    num: "01",
    icon: Sparkles,
    title: "Choisissez",
    text: "Sélectionnez votre modèle.",
  },
  {
    num: "02",
    icon: Palette,
    title: "Personnalisez",
    text: "Textes, photos & musique.",
  },
  {
    num: "03",
    icon: Send,
    title: "Partagez",
    text: "Lien WhatsApp & suivi RSVP.",
  },
];

const SERVICES = [
  {
    num: "01",
    icon: Sparkles,
    title: "Invitations",
    text: "Animées avec musique ou cartes épurées.",
    href: "/invitations",
    cta: "Découvrir",
  },
  {
    num: "02",
    icon: Users,
    title: "Suivi RSVP",
    text: "Confirmations & livre d'or en direct.",
    href: "/create",
    cta: "Créer",
  },
  {
    num: "03",
    icon: Gift,
    title: "Vœux & Mots doux",
    text: "Cartes & attentions prêtes à envoyer.",
    href: "/voeux",
    cta: "Explorer",
  },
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

      {/* 3 bis. APRÈS L'ENVOI — contacts, réponses, remerciements */}
      <AfterSendSection />

      {/* 4. COMMENT ÇA MARCHE — Grand format velours & or */}
      <section
        className="bg-velvet-dark relative overflow-hidden text-white"
        style={{
          backgroundColor: "#160e08",
          backgroundImage:
            "radial-gradient(ellipse 65% 45% at 50% 0%, rgba(212, 175, 55, 0.16), transparent 70%), linear-gradient(180deg, #21150c 0%, #170f09 55%, #110b06 100%)",
          color: "#fbf3e4",
          padding: "clamp(4.5rem, 8vw, 7rem) clamp(1.25rem, 4vw, 2.5rem)",
        }}
      >
        <div className="relative max-w-7xl mx-auto">
          <SectionHeading
            dark
            eyebrow="Comment ça marche"
            title={
              <>
                En <span className="italic text-gold-foil font-normal">3 étapes</span>
              </>
            }
          />

          <Reveal
            className="grid grid-cols-1 md:grid-cols-3"
            style={{ gap: "clamp(1.25rem, 2.5vw, 2rem)" }}
          >
            {STEPS.map((s) => (
              <article
                key={s.num}
                className="card-velvet flex flex-col justify-between"
                style={{
                  padding: "clamp(1.85rem, 3.5vw, 2.75rem)",
                  minHeight: "240px",
                  borderRadius: "1.75rem",
                  border: "1px solid rgba(212, 175, 55, 0.28)",
                  background:
                    "linear-gradient(180deg, rgba(255, 248, 235, 0.08) 0%, rgba(255, 248, 235, 0.03) 100%)",
                  boxShadow: "0 22px 50px -24px rgba(0, 0, 0, 0.75)",
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="font-serif text-gold-foil font-normal"
                    style={{ fontSize: "clamp(2.6rem, 5vw, 3.6rem)", lineHeight: 1 }}
                  >
                    {s.num}
                  </span>
                  <span
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                    style={{
                      width: "3rem",
                      height: "3rem",
                      borderRadius: "1rem",
                      backgroundColor: "rgba(212, 175, 55, 0.14)",
                      border: "1px solid rgba(212, 175, 55, 0.35)",
                      color: "#f0d999",
                    }}
                  >
                    <s.icon size={21} strokeWidth={1.6} />
                  </span>
                </div>

                <div style={{ marginTop: "2.25rem" }}>
                  <h3
                    className="font-serif leading-snug"
                    style={{
                      color: "#fbf3e4",
                      fontSize: "clamp(1.5rem, 3vw, 1.85rem)",
                    }}
                  >
                    {s.title}
                  </h3>
                  <p
                    className="leading-relaxed"
                    style={{
                      marginTop: "0.65rem",
                      fontSize: "1rem",
                      color: "rgba(243, 232, 214, 0.85)",
                    }}
                  >
                    {s.text}
                  </p>
                </div>
              </article>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 5. NOS SERVICES — Grand format soie & or */}
      <section
        id="services"
        className="bg-silk relative overflow-hidden"
        style={{
          backgroundColor: "#f8efe2",
          padding: "clamp(4.5rem, 8vw, 7rem) clamp(1.25rem, 4vw, 2.5rem)",
        }}
      >
        <div className="relative max-w-7xl mx-auto">
          <SectionHeading
            eyebrow="Evenium"
            title={
              <>
                Nos <span className="italic text-gold-foil font-normal">Services</span>
              </>
            }
          />

          <Reveal
            className="grid grid-cols-1 md:grid-cols-3"
            style={{ gap: "clamp(1.25rem, 2.5vw, 2rem)" }}
          >
            {SERVICES.map((s) => (
              <Link
                key={s.title}
                href={s.href}
                className="card-lux group flex flex-col justify-between hover:-translate-y-1.5 hover:shadow-[0_26px_55px_-22px_rgba(143,111,51,0.38)] transition-all duration-500"
                style={{
                  padding: "clamp(1.85rem, 3.5vw, 2.75rem)",
                  minHeight: "265px",
                  borderRadius: "1.75rem",
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="rounded-2xl shadow-md flex items-center justify-center shrink-0"
                    style={{
                      width: "3.25rem",
                      height: "3.25rem",
                      borderRadius: "1rem",
                      background: "linear-gradient(180deg, #3b2717 0%, #150d07 100%)",
                      color: "#f0d999",
                    }}
                  >
                    <s.icon size={22} strokeWidth={1.6} />
                  </span>
                  <span
                    className="font-serif"
                    style={{
                      fontSize: "1.85rem",
                      lineHeight: 1,
                      color: "rgba(143, 111, 51, 0.45)",
                    }}
                  >
                    {s.num}
                  </span>
                </div>

                <div style={{ margin: "1.75rem 0" }}>
                  <h3
                    className="font-serif leading-snug"
                    style={{
                      color: "#1d120a",
                      fontSize: "clamp(1.5rem, 3vw, 1.85rem)",
                    }}
                  >
                    {s.title}
                  </h3>
                  <p
                    className="leading-relaxed"
                    style={{
                      marginTop: "0.6rem",
                      fontSize: "1rem",
                      color: "#4a3d30",
                    }}
                  >
                    {s.text}
                  </p>
                </div>

                <span
                  className="font-semibold uppercase inline-flex items-center justify-between"
                  style={{
                    paddingTop: "1rem",
                    borderTop: "1px solid #e8dcc7",
                    fontSize: "0.75rem",
                    letterSpacing: "0.16em",
                    color: "#8f6f33",
                  }}
                >
                  <span>{s.cta}</span>
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 6. TARIFS */}
      <PricingSection />

      {/* 7. CTA FINAL — Grand format sombre velours & or */}
      <section
        style={{
          backgroundColor: "#fbf6ee",
          padding: "clamp(3.75rem, 7vw, 6rem) clamp(1.25rem, 4vw, 2.5rem)",
        }}
      >
        <Reveal className="max-w-7xl mx-auto">
          <div
            className="bg-velvet-dark relative overflow-hidden text-center shadow-2xl"
            style={{
              backgroundColor: "#150d07",
              backgroundImage:
                "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(212, 175, 55, 0.2), transparent 70%), linear-gradient(160deg, #24170d 0%, #150d07 60%, #1d120a 100%)",
              border: "1px solid rgba(201, 164, 94, 0.35)",
              borderRadius: "2rem",
              padding: "clamp(3.5rem, 7vw, 5.75rem) clamp(1.5rem, 5vw, 3.5rem)",
            }}
          >
            <h2
              className="relative font-serif max-w-3xl mx-auto leading-[1.12]"
              style={{
                color: "#fbf3e4",
                fontSize: "clamp(2.2rem, 5.2vw, 3.6rem)",
                marginBottom: "2.25rem",
              }}
            >
              Invitez avec{" "}
              <span className="italic text-gold-foil font-normal">élégance</span>.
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
                boxShadow:
                  "0 14px 32px -10px rgba(212, 175, 55, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.55)",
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
