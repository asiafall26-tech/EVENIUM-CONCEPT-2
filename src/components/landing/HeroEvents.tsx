"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Accueil : une arche dorée (clin d'œil aux portes des cérémonies), un titre calligraphié
 * et la promesse en une ligne.
 */
export default function HeroEvents({ startingPriceFcfa = 2000 }: { startingPriceFcfa?: number }) {
  const fade = (delay: number, y = 12) => ({
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.72, delay, ease: EASE },
  });

  return (
    <section
      className="hero-paper relative w-full flex flex-col items-center justify-center overflow-hidden"
      style={{
        minHeight: "max(640px, calc(100svh - 4.5rem))",
        paddingTop: "clamp(3.5rem, 9vh, 6rem)",
        paddingBottom: "clamp(3.5rem, 9vh, 6rem)",
        paddingLeft: "clamp(1.25rem, 4vw, 2.5rem)",
        paddingRight: "clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      {/* Arche dorée en filigrane */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.4, ease: EASE }}
        className="hero-arch pointer-events-none absolute left-1/2 -translate-x-1/2"
      />

      <div className="relative z-10 w-full max-w-5xl mx-auto flex flex-col items-center text-center">
        <motion.p
          {...fade(0.05, 6)}
          className="uppercase"
          style={{ color: "#8f6f33", fontSize: "clamp(0.74rem, 1.6vw, 0.86rem)", fontWeight: 500, letterSpacing: "0.38em" }}
        >
          Invitations digitales
        </motion.p>
        <motion.span {...fade(0.1, 4)} aria-hidden="true" className="ornament" style={{ marginTop: "0.9rem", width: "9rem" }}>
          ✦
        </motion.span>

        <motion.h1
          {...fade(0.16, 14)}
          className="font-serif italic font-normal text-balance"
          style={{ marginTop: "clamp(1.75rem, 5vh, 3rem)", fontSize: "clamp(2.7rem, 8.5vw, 5.6rem)", lineHeight: 1.05, color: "#22160d" }}
        >
          Il y a des jours qu&apos;on attend
          <span
            className="block font-script not-italic text-gold-foil"
            style={{ fontSize: "1.4em", lineHeight: 1.05, marginTop: "0.05em" }}
          >
            toute une vie
          </span>
        </motion.h1>

        <motion.p
          {...fade(0.26, 8)}
          className="font-serif italic"
          style={{ marginTop: "0.9rem", fontSize: "clamp(1.3rem, 3.4vw, 1.85rem)", color: "#6b5434" }}
        >
          Annoncez-les comme il se doit.
        </motion.p>

        <motion.div
          {...fade(0.36, 10)}
          className="flex flex-col sm:flex-row items-center justify-center w-full sm:w-auto"
          style={{ marginTop: "clamp(2.5rem, 6vh, 3.5rem)", gap: "1rem" }}
        >
          <Link href="/create" className="btn-lux w-full sm:w-auto group" style={{ padding: "1.25rem 2.8rem", fontSize: "0.86rem" }}>
            <span>Créer mon invitation</span>
            <ArrowRight size={18} strokeWidth={1.75} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
          </Link>
          <Link href="/invitations" className="btn-lux-light w-full sm:w-auto" style={{ padding: "1.25rem 2.6rem", fontSize: "0.86rem" }}>
            Voir les modèles
          </Link>
        </motion.div>

        <motion.p {...fade(0.44, 6)} style={{ marginTop: "1.4rem", fontSize: "clamp(0.9rem, 1.8vw, 1rem)", color: "#6b5434" }}>
          5 minutes · dès <strong style={{ color: "#22160d", fontWeight: 600 }}>{startingPriceFcfa.toLocaleString("fr-FR")} F</strong> · sans abonnement
        </motion.p>

      </div>
    </section>
  );
}
