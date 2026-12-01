import Link from "next/link";
import { ArrowRight, Sparkles, Users, Gift, Palette, Send, HeartHandshake } from "lucide-react";
import PricingSection from "@/components/ui/PricingSection";
import HeroEvents from "@/components/landing/HeroEvents";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";
import HomeShowcase from "@/components/landing/HomeShowcase";
import { mockInvitationModels } from "@/data/mock/invitations";
import { createClient } from "@/utils/supabase/server";
import { fetchModelDefaults } from "@/lib/modelDefaults";
import { fetchCustomModels } from "@/lib/customModels";
import { buildShowcase } from "@/lib/showcase";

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
    tag: "Sélection",
    icon: Sparkles,
    title: "Choisissez votre univers",
    text: "Parcourez notre collection d'invitations animées avec musique ou de cartes digitales raffinées et sélectionnez celle qui vous ressemble.",
  },
  {
    num: "02",
    tag: "Personnalisation",
    icon: Palette,
    title: "Façonnez chaque détail",
    text: "Personnalisez vos textes, ajoutez vos photos, votre programme et votre mélodie d'ambiance directement depuis l'aperçu interactif.",
  },
  {
    num: "03",
    tag: "Partage & Suivi",
    icon: Send,
    title: "Invitez & suivez en direct",
    text: "Diffusez votre lien officiel sur WhatsApp en un clic et consultez les confirmations (RSVP) ainsi que les vœux de vos proches en temps réel.",
  },
];

const SERVICES = [
  {
    num: "01",
    eyebrow: "Faire-part haute couture",
    icon: Sparkles,
    title: "Invitations sur-mesure",
    description:
      "Des invitations digitales animées avec musique d'ambiance, galerie photos et programme détaillé, ou des cartes statiques à l'esthétique épurée.",
    highlights: ["Animations fluides & musique", "Personnalisation libre en direct"],
    href: "/invitations",
    cta: "Explorer les modèles",
  },
  {
    num: "02",
    eyebrow: "Gestion des convives",
    icon: Users,
    title: "Suivi des invités & RSVP",
    description:
      "Centralisez automatiquement les confirmations de présence, le nombre d'accompagnants et les mots doux de vos invités dans votre espace dédié.",
    highlights: ["Confirmations en temps réel", "Livre d'or & réponses WhatsApp"],
    href: "/create",
    cta: "Créer mon invitation",
  },
  {
    num: "03",
    eyebrow: "Attentions précieuses",
    icon: Gift,
    title: "Vœux & Cartes d'exception",
    description:
      "Célébrations d'anniversaire, mots doux scellés à la cire et invitations secrètes en couple, prêts à envoyer en quelques instants.",
    highlights: ["Vœux festifs & Mots doux", "Partage immédiat par lien"],
    badge: "Nouveau",
    href: "/voeux",
    cta: "Découvrir la collection",
  },
];

export default async function Home() {
  const showcaseModels = await getShowcaseModels();
  return (
    <main className="flex-1 bg-[#fbf6ee] overflow-x-clip">
      {/* 1. HERO — lumineux, chic et sans ornements superflus */}
      <HeroEvents />

      {/* 2. LA COLLECTION D'INVITATIONS (temps réel automatique) */}
      <HomeShowcase initialModels={showcaseModels} />

      {/* 3. COMMENT ÇA MARCHE — Section velours noir & or, contraste garanti */}
      <section
        className="bg-velvet-dark bg-gradient-to-b from-[#24170d] via-[#1c120a] to-[#140c06] relative overflow-hidden text-white py-24 md:py-28 px-5 sm:px-6 lg:px-8"
        style={{
          backgroundColor: "#160e08",
          backgroundImage:
            "radial-gradient(ellipse 65% 45% at 50% 0%, rgba(212, 175, 55, 0.16), transparent 70%), linear-gradient(180deg, #21150c 0%, #170f09 55%, #110b06 100%)",
          color: "#fbf3e4",
        }}
      >
        <div className="relative max-w-6xl mx-auto">
          <SectionHeading
            dark
            eyebrow="Comment ça marche"
            title={
              <>
                Votre invitation prête en{" "}
                <span className="italic text-gold-foil font-normal">3 étapes</span>
              </>
            }
            lead="Une expérience fluide, pensée pour créer et partager votre faire-part en quelques minutes."
          />

          <Reveal className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-7">
            {STEPS.map((s) => (
              <article
                key={s.num}
                className="card-velvet p-7 sm:p-8 flex flex-col justify-between relative overflow-hidden"
                style={{
                  borderRadius: "1.5rem",
                  border: "1px solid rgba(212, 175, 55, 0.28)",
                  background:
                    "linear-gradient(180deg, rgba(255, 248, 235, 0.08) 0%, rgba(255, 248, 235, 0.03) 100%)",
                  boxShadow: "0 22px 50px -24px rgba(0, 0, 0, 0.75)",
                }}
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <span className="font-serif text-4xl sm:text-5xl leading-none text-gold-foil font-normal">
                      {s.num}
                    </span>
                    <span
                      className="w-11 h-11 rounded-2xl flex items-center justify-center"
                      style={{
                        backgroundColor: "rgba(212, 175, 55, 0.14)",
                        border: "1px solid rgba(212, 175, 55, 0.35)",
                        color: "#f0d999",
                      }}
                    >
                      <s.icon size={19} strokeWidth={1.6} />
                    </span>
                  </div>

                  <p
                    className="text-[10px] font-semibold uppercase tracking-[0.24em] mb-2"
                    style={{ color: "#e7c97f" }}
                  >
                    {s.tag}
                  </p>
                  <h3
                    className="font-serif text-2xl leading-snug"
                    style={{ color: "#fbf3e4" }}
                  >
                    {s.title}
                  </h3>
                  <p
                    className="mt-3 text-sm leading-relaxed"
                    style={{ color: "rgba(243, 232, 214, 0.85)" }}
                  >
                    {s.text}
                  </p>
                </div>
              </article>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 4. NOS SERVICES — Écrin soie & or, cartes éditoriales chics */}
      <section
        id="services"
        className="bg-silk relative overflow-hidden py-24 md:py-28 px-5 sm:px-6 lg:px-8"
        style={{ backgroundColor: "#f8efe2" }}
      >
        <div className="relative max-w-6xl mx-auto">
          <SectionHeading
            eyebrow="Savoir-faire Evenium"
            title={
              <>
                Nos <span className="italic text-gold-foil font-normal">Services</span>
              </>
            }
            lead="Des créations digitales pensées pour émerveiller vos invités dès la première seconde."
            className="mb-12 md:mb-16"
          />

          <Reveal className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-7">
            {SERVICES.map((s) => (
              <Link
                key={s.title}
                href={s.href}
                className="card-lux group p-7 sm:p-8 flex flex-col justify-between hover:-translate-y-1.5 hover:shadow-[0_26px_55px_-22px_rgba(143,111,51,0.38)] transition-all duration-500 min-h-[290px]"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <span
                      className="w-12 h-12 rounded-2xl shadow-md flex items-center justify-center"
                      style={{
                        background: "linear-gradient(180deg, #3b2717 0%, #150d07 100%)",
                        color: "#f0d999",
                      }}
                    >
                      <s.icon size={20} strokeWidth={1.6} />
                    </span>
                    <div className="flex items-center gap-2">
                      {"badge" in s && s.badge && (
                        <span
                          className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider"
                          style={{
                            backgroundColor: "rgba(184, 146, 74, 0.18)",
                            color: "#8f6f33",
                          }}
                        >
                          {s.badge}
                        </span>
                      )}
                      <span
                        className="font-serif text-2xl"
                        style={{ color: "rgba(143, 111, 51, 0.5)" }}
                      >
                        {s.num}
                      </span>
                    </div>
                  </div>

                  <p
                    className="text-[10px] font-semibold uppercase tracking-[0.22em] mb-1.5"
                    style={{ color: "#8f6f33" }}
                  >
                    {s.eyebrow}
                  </p>
                  <h3
                    className="font-serif text-2xl leading-snug"
                    style={{ color: "#1d120a" }}
                  >
                    {s.title}
                  </h3>
                  <p
                    className="mt-3 text-sm leading-relaxed"
                    style={{ color: "#4a3d30" }}
                  >
                    {s.description}
                  </p>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {s.highlights.map((h) => (
                      <span
                        key={h}
                        className="px-3 py-1 rounded-full text-[11px] font-medium"
                        style={{
                          backgroundColor: "#f3eadb",
                          color: "#4a3d30",
                        }}
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                </div>

                <span
                  className="mt-7 pt-4 border-t border-[#e8dcc7] text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center justify-between transition-colors"
                  style={{ color: "#8f6f33" }}
                >
                  <span>{s.cta}</span>
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 5. FORMULE PREMIUM & CRÉATIONS EXPRESS */}
      <PricingSection />

      {/* 6. CTA FINAL — Écrin sombre velours & or, net, contrasté et raffiné */}
      <section className="px-5 sm:px-6 lg:px-8 py-20 md:py-24 bg-[#fbf6ee]">
        <Reveal className="max-w-5xl mx-auto">
          <div
            className="bg-velvet-dark relative overflow-hidden rounded-[2rem] px-6 sm:px-14 py-16 md:py-20 text-center shadow-2xl"
            style={{
              backgroundColor: "#150d07",
              backgroundImage:
                "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(212, 175, 55, 0.2), transparent 70%), linear-gradient(160deg, #24170d 0%, #150d07 60%, #1d120a 100%)",
              border: "1px solid rgba(201, 164, 94, 0.35)",
              borderRadius: "2rem",
            }}
          >
            <div
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[10.5px] font-semibold uppercase tracking-[0.24em] mb-5"
              style={{
                backgroundColor: "rgba(255, 248, 235, 0.08)",
                border: "1px solid rgba(201, 164, 94, 0.42)",
                color: "#f0d999",
              }}
            >
              <HeartHandshake size={13} style={{ color: "#e7c97f" }} />
              <span>Prêt à commencer</span>
            </div>

            <h2
              className="relative font-serif text-3xl sm:text-4xl md:text-5xl mb-4 max-w-2xl mx-auto leading-tight"
              style={{ color: "#fbf3e4" }}
            >
              Annoncez votre événement avec{" "}
              <span className="italic text-gold-foil font-normal">élégance</span>
            </h2>

            <p
              className="relative text-sm sm:text-base max-w-lg mx-auto mb-9 leading-relaxed"
              style={{ color: "rgba(243, 232, 214, 0.88)", marginBottom: "2.25rem" }}
            >
              Choisissez votre modèle, personnalisez-le en quelques minutes et partagez-le immédiatement à tous vos proches sur WhatsApp.
            </p>

            <Link
              href="/create"
              className="btn-gold-foil inline-flex items-center justify-center gap-2.5 rounded-full px-9 sm:px-11 py-4 text-xs sm:text-[13px] font-bold uppercase tracking-[0.14em] group"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.65rem",
                borderRadius: "9999px",
                background: "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 48%, #d4af57 100%)",
                color: "#170f09",
                fontWeight: 700,
                boxShadow:
                  "0 14px 32px -10px rgba(212, 175, 55, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.55)",
              }}
            >
              <span>Commencer maintenant</span>
              <ArrowRight size={16} strokeWidth={2} className="transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
