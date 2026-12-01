"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export default function HeroEvents() {
  const fade = (delay: number, y = 12) => ({
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.75, delay, ease: EASE },
  });

  return (
    <section className="relative w-full min-h-[calc(100dvh-4.5rem)] sm:min-h-[calc(100dvh-5rem)] flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#fbf8f3] via-[#f9f3e9] to-[#f7efe2]">
      {/* Halo lumineux très doux en arrière-plan */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] sm:w-[760px] h-[420px] sm:h-[520px] rounded-full bg-[#ecd8b4]/35 blur-[120px]"
      />

      {/* Contenu éditorial épuré */}
      <div className="relative z-10 w-full max-w-3xl mx-auto px-6 sm:px-10 py-16 sm:py-24 flex flex-col items-center text-center">
        <motion.span
          {...fade(0.05, 6)}
          className="inline-flex items-center px-4 py-1.5 rounded-full bg-white/80 backdrop-blur-sm text-[11px] sm:text-xs font-medium uppercase tracking-[0.25em] text-[#8f6f33] shadow-[0_2px_12px_rgba(29,18,10,0.04)]"
        >
          Invitations digitales d&apos;exception
        </motion.span>

        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.15, ease: EASE }}
          className="mt-7 font-display not-italic font-normal text-[3.75rem] sm:text-7xl md:text-[6.5rem] leading-[0.98] tracking-[-0.02em] text-[#1f160f]"
        >
          Evenium
        </motion.h1>

        <motion.h2
          {...fade(0.3, 12)}
          className="mt-6 sm:mt-8 font-serif italic font-normal text-2xl sm:text-4xl md:text-[2.75rem] leading-[1.25] text-[#2c1f14] max-w-2xl"
        >
          Il y a des jours qu&apos;on attend toute une vie. Annoncez-les comme il se doit.
        </motion.h2>

        <motion.p
          {...fade(0.45, 10)}
          className="mt-5 sm:mt-6 max-w-xl text-sm sm:text-base md:text-lg leading-relaxed text-[#5c4f42]"
        >
          Mariage, baptême, anniversaire, henné time… Créez une invitation interactive raffinée et suivez les réponses de vos proches en toute simplicité.
        </motion.p>

        <motion.div
          {...fade(0.6, 10)}
          className="mt-9 sm:mt-11 flex flex-col sm:flex-row items-center gap-4 sm:gap-5 w-full sm:w-auto"
        >
          <Link
            href="/create"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full bg-[#1f160f] hover:bg-[#312217] text-[#f7e7c2] text-xs sm:text-sm font-semibold tracking-wide shadow-[0_12px_30px_-10px_rgba(31,22,15,0.45)] transition-all hover:-translate-y-0.5"
          >
            <span>Créer mon invitation</span>
            <ArrowRight size={16} strokeWidth={1.75} className="text-[#e7c97f]" />
          </Link>
          <Link
            href="/invitations"
            className="w-full sm:w-auto inline-flex items-center justify-center px-7 py-4 rounded-full bg-white/85 hover:bg-white text-[#2c1f14] text-xs sm:text-sm font-semibold tracking-wide shadow-[0_4px_20px_rgba(31,22,15,0.05)] transition-all hover:-translate-y-0.5"
          >
            Découvrir les modèles
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
