"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export default function HeroEvents() {
  const fade = (delay: number, y = 12) => ({
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.75, delay, ease: EASE },
  });

  return (
    <section
      className="bg-silk relative w-full min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-5rem)] flex items-center justify-center overflow-hidden"
      style={{ backgroundColor: "#f8efe2" }}
    >
      <div className="relative z-10 w-full max-w-5xl mx-auto px-6 sm:px-10 py-24 sm:py-32 flex flex-col items-center text-center">
        <motion.span
          {...fade(0.05, 6)}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white/85 border border-[#d9c08c]/55 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.24em] text-[#8f6f33] shadow-xs"
          style={{ color: "#8f6f33" }}
        >
          <Sparkles size={13} className="text-[#b8924a]" />
          <span>L&apos;élite de l&apos;événementiel</span>
        </motion.span>

        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.14, ease: EASE }}
          className="mt-8 font-display not-italic font-normal text-[4.5rem] sm:text-8xl md:text-[9rem] leading-[0.94] tracking-[-0.02em] hero-shimmer"
        >
          Evenium
        </motion.h1>

        <motion.p
          {...fade(0.3, 12)}
          className="mt-7 sm:mt-9 font-serif italic font-normal text-2xl sm:text-4xl md:text-[3rem] leading-[1.2] max-w-2xl"
          style={{ color: "#22160d" }}
        >
          Annoncez vos plus beaux jours.
        </motion.p>

        <motion.div
          {...fade(0.45, 10)}
          className="mt-10 sm:mt-12 flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto"
        >
          <Link
            href="/create"
            className="btn-lux w-full sm:w-auto px-10 sm:px-12 py-4 sm:py-5 text-xs sm:text-sm group"
          >
            <span>Créer mon invitation</span>
            <ArrowRight size={16} strokeWidth={1.75} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
          </Link>
          <Link
            href="/invitations"
            className="btn-lux-light w-full sm:w-auto px-9 py-4 sm:py-5 text-xs sm:text-sm"
          >
            Voir les modèles
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
