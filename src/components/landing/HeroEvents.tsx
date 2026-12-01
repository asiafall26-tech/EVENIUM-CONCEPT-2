"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles, Music, MessageCircleHeart } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export default function HeroEvents() {
  const fade = (delay: number, y = 12) => ({
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.75, delay, ease: EASE },
  });

  return (
    <section className="bg-silk relative w-full min-h-[calc(100dvh-4.5rem)] sm:min-h-[calc(100dvh-5rem)] flex items-center justify-center overflow-hidden">
      {/* Contenu éditorial chic, aéré et sans ornements superflus */}
      <div className="relative z-10 w-full max-w-4xl mx-auto px-6 sm:px-10 py-16 sm:py-24 flex flex-col items-center text-center">
        <motion.span
          {...fade(0.05, 6)}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/85 border border-[#d9c08c]/55 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#8f6f33] shadow-xs"
        >
          <Sparkles size={12} className="text-[#b8924a]" />
          <span>Maison d&apos;invitations digitales</span>
        </motion.span>

        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.14, ease: EASE }}
          className="mt-6 font-display not-italic font-normal text-[4rem] sm:text-8xl md:text-[7.5rem] leading-[0.95] tracking-[-0.02em] hero-shimmer"
        >
          Evenium
        </motion.h1>

        <motion.h2
          {...fade(0.28, 12)}
          className="mt-6 sm:mt-8 font-serif italic font-normal text-2xl sm:text-4xl md:text-[2.95rem] leading-[1.22] text-[#22160d] max-w-2xl"
        >
          Il y a des jours qu&apos;on attend toute une vie. Annoncez-les comme il se doit.
        </motion.h2>

        <motion.p
          {...fade(0.42, 10)}
          className="mt-5 sm:mt-6 max-w-xl text-[15px] sm:text-base md:text-lg leading-relaxed text-[#4f4134]"
        >
          Mariage, baptême, anniversaire, henné time… Créez une invitation interactive haute couture et suivez les réponses de vos proches en temps réel.
        </motion.p>

        <motion.div
          {...fade(0.56, 10)}
          className="mt-9 sm:mt-11 flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto"
        >
          <Link
            href="/create"
            className="btn-lux w-full sm:w-auto px-9 sm:px-11 py-4 text-xs sm:text-[13px] group"
          >
            <span>Créer mon invitation</span>
            <ArrowRight size={16} strokeWidth={1.75} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
          </Link>
          <Link
            href="/invitations"
            className="btn-lux-light w-full sm:w-auto px-8 py-4 text-xs sm:text-[13px]"
          >
            Découvrir les modèles
          </Link>
        </motion.div>

        {/* Signature discrète des 3 points forts */}
        <motion.div
          {...fade(0.7, 8)}
          className="mt-10 sm:mt-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-xs text-[#6e5c49]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Music size={13} className="text-[#b8924a]" />
            <span>Modèles animés &amp; musique</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageCircleHeart size={13} className="text-[#b8924a]" />
            <span>Suivi RSVP &amp; Livre d&apos;or</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles size={13} className="text-[#b8924a]" />
            <span>Partage instantané WhatsApp</span>
          </span>
        </motion.div>
      </div>
    </section>
  );
}
