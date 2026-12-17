import Link from "next/link";
import { ArrowRight, Sparkles, Gift, Heart, Mail, FileText, Check } from "lucide-react";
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
import { buildShowcase } from "@/lib/showcase";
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
  {
    icon: FileText,
    title: "Cartes statiques",
    price: "2 000 F CFA",
    subtitle: "Faire-part & cartons digitaux épurés",
    features: [
      "Mariage musulman, église, baptême, Aqiqah, anniversaire",
      "Textes, date, lieu et photo personnalisables",
      "Itinéraire Google Maps & partage WhatsApp / SMS",
      "Formulaire de réponse & suivi des présences en direct",
    ],
  },
  {
    icon: Sparkles,
    title: "Invitations animées",
    price: "14 000 F CFA",
    subtitle: "Scénographie vidéo, musique & espace complet",
    featured: true,
    features: [
      "Ouverture cinématique animée avec musique au choix",
      "Galerie photos, programme, dress code & itinéraire",
      "Gestion des invités, RSVP en direct & livre d'or",
      "Budget Planner, Agenda & messagerie intégrée",
    ],
  },
  {
    icon: Gift,
    title: "Vœux & Célébrations",
    price: "1 500 F CFA",
    subtitle: "Anniversaires, naissances, mariages & fêtes",
    features: [
      "Carte animée et message entièrement personnalisables",
      "Lien privé prêt à partager sur WhatsApp ou SMS",
      "Suivi de lecture en direct (ouvert / consulté)",
      "Réaction et petit mot de réponse du destinataire",
    ],
  },
  {
    icon: Mail,
    title: "Mots doux",
    price: "1 500 F CFA",
    subtitle: "Lettres confidentielles scellées à la cire",
    features: [
      "Lettre intime pour une personne qui vous est chère",
      "Enveloppe digitale scellée au cachet de cire",
      "Notification dès l'ouverture de votre message",
      "Réponse et réaction complice en un clic",
    ],
  },
  {
    icon: Heart,
    title: "Invitations Couple",
    price: "5 000 F CFA",
    subtitle: "Rendez-vous secrets & moments à deux",
    features: [
      "Dîner aux chandelles, brunch ou soirée surprise",
      "Scénographie romantique avec date, heure et lieu",
      "Confirmation directe de votre partenaire en ligne",
      "Suivi d'ouverture et échange privé intégré",
    ],
  },
];

export default async function Home() {
  const showcaseModels = await getShowcaseModels();
  return (
    <main className="flex-1 bg-[#fbf6ee] overflow-x-clip">
      {/* 1. HERO */}
      <HeroEvents />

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

      {/* 6. NOS SERVICES — présentation des formules et fonctionnalités rattachées (sans redirection vers les modèles) */}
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
            lead="Chaque formule inclut ses propres fonctionnalités, pensées pour votre moment."
          />
          <Reveal className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3" style={{ gap: "clamp(1rem, 2.2vw, 1.5rem)" }}>
            {SERVICES.map((s) => {
              const dark = Boolean(s.featured);
              return (
                <article
                  key={s.title}
                  className="flex flex-col text-left transition-shadow duration-300"
                  style={{
                    padding: "clamp(1.5rem, 3vw, 2rem)",
                    borderRadius: "1.5rem",
                    border: dark ? "1px solid rgba(201, 164, 94, 0.45)" : "1px solid #eadfcb",
                    background: dark
                      ? "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(212, 175, 55, 0.18), transparent 70%), linear-gradient(160deg, #24170d 0%, #150d07 75%)"
                      : "#ffffff",
                    color: dark ? "#fbf3e4" : "#1d120a",
                    boxShadow: dark
                      ? "0 24px 48px -28px rgba(21, 13, 7, 0.6)"
                      : "0 14px 32px -26px rgba(143, 111, 51, 0.28)",
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="flex items-center justify-center shrink-0"
                      style={{
                        width: "2.9rem",
                        height: "2.9rem",
                        borderRadius: "9999px",
                        background: dark
                          ? "rgba(212, 175, 55, 0.14)"
                          : "linear-gradient(180deg, #3b2717 0%, #150d07 100%)",
                        border: dark ? "1px solid rgba(212, 175, 55, 0.4)" : "none",
                        color: "#f0d999",
                      }}
                    >
                      <s.icon size={18} strokeWidth={1.6} />
                    </span>
                    <span
                      className="rounded-full font-semibold whitespace-nowrap"
                      style={{
                        fontSize: "0.75rem",
                        padding: "0.3rem 0.75rem",
                        backgroundColor: dark ? "rgba(212, 175, 55, 0.16)" : "#faf4e8",
                        border: dark ? "1px solid rgba(212, 175, 55, 0.35)" : "1px solid #e6d7bd",
                        color: dark ? "#f3dfaa" : "#8f6f33",
                      }}
                    >
                      {s.price}
                    </span>
                  </div>

                  <h3 className="font-serif" style={{ marginTop: "1rem", fontSize: "1.45rem", lineHeight: 1.15 }}>
                    {s.title}
                  </h3>
                  <p
                    style={{
                      marginTop: "0.25rem",
                      fontSize: "0.84rem",
                      color: dark ? "rgba(243, 232, 214, 0.72)" : "#6b5434",
                    }}
                  >
                    {s.subtitle}
                  </p>

                  <ul
                    className="flex flex-col"
                    style={{
                      gap: "0.55rem",
                      marginTop: "1.15rem",
                      paddingTop: "1.1rem",
                      borderTop: dark ? "1px solid rgba(212, 175, 55, 0.18)" : "1px solid #f0e6d6",
                    }}
                  >
                    {s.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start"
                        style={{ gap: "0.55rem", fontSize: "0.84rem", lineHeight: 1.45 }}
                      >
                        <Check size={14} strokeWidth={2.2} style={{ color: "#c9a45e", marginTop: "0.2rem" }} className="shrink-0" />
                        <span style={{ color: dark ? "rgba(251, 243, 228, 0.9)" : "#3a2c1e" }}>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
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
