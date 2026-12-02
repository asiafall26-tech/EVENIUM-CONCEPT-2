import Link from "next/link";
import { ArrowRight, Sparkles, Users, Gift, Palette, Send } from "lucide-react";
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
      <HeroEvents />

      {/* 2. LA COLLECTION */}
      <HomeShowcase initialModels={showcaseModels} />

      {/* 3. COMMENT ÇA MARCHE — Grand format velours & or */}
      <section
        className="bg-velvet-dark bg-gradient-to-b from-[#24170d] via-[#1c120a] to-[#140c06] relative overflow-hidden text-white py-28 sm:py-36 px-5 sm:px-8 lg:px-10"
        style={{
          backgroundColor: "#160e08",
          backgroundImage:
            "radial-gradient(ellipse 65% 45% at 50% 0%, rgba(212, 175, 55, 0.16), transparent 70%), linear-gradient(180deg, #21150c 0%, #170f09 55%, #110b06 100%)",
          color: "#fbf3e4",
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

          <Reveal className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {STEPS.map((s) => (
              <article
                key={s.num}
                className="card-velvet p-9 sm:p-11 lg:p-12 flex flex-col justify-between min-h-[250px] sm:min-h-[290px]"
                style={{
                  borderRadius: "1.75rem",
                  border: "1px solid rgba(212, 175, 55, 0.28)",
                  background:
                    "linear-gradient(180deg, rgba(255, 248, 235, 0.08) 0%, rgba(255, 248, 235, 0.03) 100%)",
                  boxShadow: "0 22px 50px -24px rgba(0, 0, 0, 0.75)",
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif text-5xl sm:text-6xl leading-none text-gold-foil font-normal">
                    {s.num}
                  </span>
                  <span
                    className="w-12 h-12 rounded-2xl flex items-center justify-center"
                    style={{
                      backgroundColor: "rgba(212, 175, 55, 0.14)",
                      border: "1px solid rgba(212, 175, 55, 0.35)",
                      color: "#f0d999",
                    }}
                  >
                    <s.icon size={21} strokeWidth={1.6} />
                  </span>
                </div>

                <div className="mt-10">
                  <h3
                    className="font-serif text-2xl sm:text-3xl leading-snug"
                    style={{ color: "#fbf3e4" }}
                  >
                    {s.title}
                  </h3>
                  <p
                    className="mt-3 text-base sm:text-lg leading-relaxed"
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

      {/* 4. NOS SERVICES — Grand format soie & or */}
      <section
        id="services"
        className="bg-silk relative overflow-hidden py-28 sm:py-36 px-5 sm:px-8 lg:px-10"
        style={{ backgroundColor: "#f8efe2" }}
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

          <Reveal className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {SERVICES.map((s) => (
              <Link
                key={s.title}
                href={s.href}
                className="card-lux group p-9 sm:p-11 lg:p-12 flex flex-col justify-between min-h-[280px] sm:min-h-[320px] hover:-translate-y-1.5 hover:shadow-[0_26px_55px_-22px_rgba(143,111,51,0.38)] transition-all duration-500"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="w-14 h-14 rounded-2xl shadow-md flex items-center justify-center"
                    style={{
                      background: "linear-gradient(180deg, #3b2717 0%, #150d07 100%)",
                      color: "#f0d999",
                    }}
                  >
                    <s.icon size={23} strokeWidth={1.6} />
                  </span>
                  <span
                    className="font-serif text-3xl"
                    style={{ color: "rgba(143, 111, 51, 0.45)" }}
                  >
                    {s.num}
                  </span>
                </div>

                <div className="my-8">
                  <h3
                    className="font-serif text-2xl sm:text-3xl leading-snug"
                    style={{ color: "#1d120a" }}
                  >
                    {s.title}
                  </h3>
                  <p
                    className="mt-3 text-base leading-relaxed"
                    style={{ color: "#4a3d30" }}
                  >
                    {s.text}
                  </p>
                </div>

                <span
                  className="pt-4 border-t border-[#e8dcc7] text-xs sm:text-sm font-semibold uppercase tracking-[0.16em] inline-flex items-center justify-between"
                  style={{ color: "#8f6f33" }}
                >
                  <span>{s.cta}</span>
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 5. TARIFS */}
      <PricingSection />

      {/* 6. CTA FINAL — Grand format sombre velours & or */}
      <section className="px-5 sm:px-8 lg:px-10 py-24 sm:py-32 bg-[#fbf6ee]">
        <Reveal className="max-w-7xl mx-auto">
          <div
            className="bg-velvet-dark relative overflow-hidden rounded-[2rem] px-8 sm:px-16 py-20 sm:py-28 text-center shadow-2xl"
            style={{
              backgroundColor: "#150d07",
              backgroundImage:
                "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(212, 175, 55, 0.2), transparent 70%), linear-gradient(160deg, #24170d 0%, #150d07 60%, #1d120a 100%)",
              border: "1px solid rgba(201, 164, 94, 0.35)",
              borderRadius: "2rem",
            }}
          >
            <h2
              className="relative font-serif text-4xl sm:text-5xl md:text-6xl max-w-3xl mx-auto leading-[1.12]"
              style={{ color: "#fbf3e4", marginBottom: "2.5rem" }}
            >
              Invitez avec{" "}
              <span className="italic text-gold-foil font-normal">élégance</span>.
            </h2>

            <Link
              href="/create"
              className="btn-gold-foil inline-flex items-center justify-center gap-3 rounded-full px-10 sm:px-12 py-4 sm:py-5 text-xs sm:text-sm font-bold uppercase tracking-[0.16em] group"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.75rem",
                borderRadius: "9999px",
                background: "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 48%, #d4af57 100%)",
                color: "#170f09",
                fontWeight: 700,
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
