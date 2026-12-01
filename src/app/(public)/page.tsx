import Link from "next/link";
import { ArrowRight, Sparkles, Users, Gift } from "lucide-react";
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

const SERVICES = [
  {
    icon: Sparkles,
    title: "Invitations sur-mesure",
    description:
      "Des faire-part interactifs animés avec musique d'ambiance ou des cartes digitales épurées, personnalisables à votre image.",
    href: "/invitations",
  },
  {
    icon: Users,
    title: "Suivi des invités & RSVP",
    description:
      "Recueillez instantanément les confirmations de présence, les accompagnants et les vœux de vos proches depuis votre espace dédié.",
    href: "/create",
  },
  {
    icon: Gift,
    title: "Vœux & Cartes d'exception",
    description:
      "Célébrations, mots doux et attentions intimes scellées avec soin, prêts à partager en un clic sur WhatsApp.",
    badge: "Nouveau",
    href: "/voeux",
  },
];

const STEPS = [
  {
    title: "Choisissez votre modèle",
    text: "Explorez notre collection d'invitations interactives et sélectionnez l'univers qui correspond à votre événement.",
  },
  {
    title: "Personnalisez en direct",
    text: "Modifiez vos textes, ajoutez vos photos, votre programme et votre musique d'ambiance en quelques instants.",
  },
  {
    title: "Partagez & suivez les réponses",
    text: "Envoyez votre lien officiel à vos proches sur WhatsApp et suivez les confirmations ainsi que les messages reçus en temps réel.",
  },
];

export default async function Home() {
  const showcaseModels = await getShowcaseModels();
  return (
    <main className="flex-1 bg-[#fbf8f3] overflow-x-clip">
      {/* 1. HERO — épuré, doux et lumineux */}
      <HeroEvents />

      {/* 2. LA COLLECTION D'INVITATIONS (temps réel automatique) */}
      <HomeShowcase initialModels={showcaseModels} />

      {/* 3. COMMENT ÇA MARCHE — 3 étapes simples et aérées */}
      <section className="relative py-20 md:py-28 px-5 sm:px-6 lg:px-8 bg-[#f5ede0]/65">
        <div className="max-w-6xl mx-auto">
          <SectionHeading
            eyebrow="Comment ça marche"
            title={
              <>
                Votre invitation prête en{" "}
                <span className="italic text-[#8f6f33] font-normal">3 étapes</span>
              </>
            }
          />

          <Reveal className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((s, i) => (
              <article
                key={s.title}
                className="rounded-3xl bg-white/90 backdrop-blur-sm p-7 sm:p-8 shadow-[0_10px_35px_-15px_rgba(31,22,15,0.08)] hover:shadow-[0_18px_45px_-18px_rgba(143,111,51,0.18)] hover:-translate-y-1 transition-all duration-500 flex flex-col"
              >
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#f7efe2] text-[#8f6f33] font-serif text-xl font-semibold">
                  0{i + 1}
                </span>
                <h3 className="mt-6 font-serif text-xl sm:text-2xl text-[#1f160f] leading-snug">
                  {s.title}
                </h3>
                <p className="mt-3 text-sm text-[#5c4f42] leading-relaxed">
                  {s.text}
                </p>
              </article>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 4. NOS SERVICES — centrés sur l'invitation, le RSVP et les attentions */}
      <section id="services" className="py-20 md:py-28 px-5 sm:px-6 lg:px-8 bg-[#fbf8f3]">
        <div className="max-w-6xl mx-auto">
          <SectionHeading
            eyebrow="L'essentiel, sublimé"
            title={
              <>
                Nos <span className="italic text-[#8f6f33] font-normal">Services</span>
              </>
            }
            className="mb-12 md:mb-16"
          />

          <Reveal className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {SERVICES.map((s) => (
              <Link
                key={s.title}
                href={s.href}
                className="group rounded-3xl bg-white p-7 sm:p-8 shadow-[0_10px_35px_-15px_rgba(31,22,15,0.08)] hover:shadow-[0_20px_50px_-20px_rgba(143,111,51,0.22)] hover:-translate-y-1 transition-all duration-500 flex flex-col justify-between min-h-[220px]"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <span className="w-12 h-12 rounded-2xl bg-[#f7efe2] text-[#8f6f33] flex items-center justify-center transition-colors group-hover:bg-[#1f160f] group-hover:text-[#f0d999]">
                      <s.icon size={21} strokeWidth={1.6} />
                    </span>
                    {"badge" in s && s.badge && (
                      <span className="px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-[#f7efe2] text-[#8f6f33]">
                        {s.badge}
                      </span>
                    )}
                  </div>
                  <h3 className="font-serif text-xl sm:text-2xl text-[#1f160f] leading-snug">
                    {s.title}
                  </h3>
                  <p className="mt-3 text-sm text-[#5c4f42] leading-relaxed">
                    {s.description}
                  </p>
                </div>

                <span className="mt-6 text-xs font-semibold text-[#8f6f33] inline-flex items-center gap-1.5 group-hover:gap-2.5 transition-all">
                  Découvrir <ArrowRight size={14} />
                </span>
              </Link>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 5. FORMULE PREMIUM & CRÉATIONS EXPRESS */}
      <PricingSection />

      {/* 6. CTA FINAL — doux et aérien */}
      <section className="px-5 sm:px-6 lg:px-8 py-20 md:py-24 bg-[#fbf8f3]">
        <Reveal className="max-w-5xl mx-auto">
          <div className="relative overflow-hidden rounded-[2.25rem] bg-gradient-to-br from-[#f4ead9] via-[#f8f1e4] to-[#efe2cc] px-6 sm:px-12 py-16 md:py-20 text-center shadow-[0_24px_60px_-30px_rgba(85,58,24,0.2)]">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full bg-white/50 blur-[90px]"
            />
            <p className="relative text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8f6f33] mb-4">
              Prêt à commencer
            </p>
            <h2 className="relative font-serif text-3xl md:text-5xl text-[#1f160f] mb-4 max-w-2xl mx-auto leading-tight">
              Annoncez votre événement avec{" "}
              <span className="italic text-[#8f6f33] font-normal">élégance</span>
            </h2>
            <p className="relative text-sm sm:text-base text-[#5c4f42] max-w-lg mx-auto mb-9 leading-relaxed">
              Choisissez votre modèle, personnalisez-le en quelques minutes et partagez-le immédiatement à tous vos proches.
            </p>
            <Link
              href="/create"
              className="relative inline-flex items-center justify-center gap-2.5 px-9 py-4 rounded-full bg-[#1f160f] hover:bg-[#312217] text-[#f7e7c2] text-xs sm:text-sm font-semibold tracking-wide shadow-[0_12px_30px_-10px_rgba(31,22,15,0.4)] transition-all hover:-translate-y-0.5"
            >
              <span>Commencer maintenant</span>
              <ArrowRight size={16} strokeWidth={1.75} className="text-[#e7c97f]" />
            </Link>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
