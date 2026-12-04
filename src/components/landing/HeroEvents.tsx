"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export interface HeroBubble {
  label: string;
  href: string;
  image: string;
}

/**
 * Accueil : une arche dorée (clin d'œil aux portes des cérémonies), un titre calligraphié,
 * la promesse en une ligne et des bulles « stories » pour entrer par l'événement.
 */
export default function HeroEvents({ bubbles = [] }: { bubbles?: HeroBubble[] }) {
  const fade = (delay: number, y = 12) => ({
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.72, delay, ease: EASE },
  });

  return (
    <section
      className="hero-paper relative w-full flex flex-col items-center overflow-hidden"
      style={{
        paddingTop: "clamp(3rem, 8vh, 5.5rem)",
        paddingBottom: "clamp(3rem, 7vh, 4.5rem)",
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

      <div className="relative z-10 w-full max-w-3xl mx-auto flex flex-col items-center text-center">
        <motion.p
          {...fade(0.05, 6)}
          className="uppercase"
          style={{ color: "#8f6f33", fontSize: "0.72rem", fontWeight: 500, letterSpacing: "0.38em" }}
        >
          Invitations digitales
        </motion.p>
        <motion.span {...fade(0.1, 4)} aria-hidden="true" className="ornament" style={{ marginTop: "0.9rem", width: "9rem" }}>
          ✦
        </motion.span>

        <motion.h1
          {...fade(0.16, 14)}
          className="font-serif italic font-normal"
          style={{ marginTop: "clamp(1.5rem, 4vh, 2.5rem)", fontSize: "clamp(2.3rem, 7vw, 4.4rem)", lineHeight: 1.08, color: "#22160d" }}
        >
          Il y a des jours qu&apos;on attend
          <span
            className="block font-script not-italic text-gold-foil"
            style={{ fontSize: "1.45em", lineHeight: 1.25, marginTop: "0.1em", paddingBottom: "0.08em" }}
          >
            toute une vie
          </span>
        </motion.h1>

        <motion.p
          {...fade(0.26, 8)}
          className="font-serif italic"
          style={{ marginTop: "0.6rem", fontSize: "clamp(1.15rem, 3vw, 1.45rem)", color: "#6b5434" }}
        >
          Annoncez-les comme il se doit.
        </motion.p>

        <motion.div
          {...fade(0.36, 10)}
          className="flex flex-col sm:flex-row items-center justify-center w-full sm:w-auto"
          style={{ marginTop: "clamp(2rem, 4.5vh, 2.75rem)", gap: "0.9rem" }}
        >
          <Link href="/create" className="btn-lux w-full sm:w-auto group" style={{ padding: "1.15rem 2.5rem", fontSize: "0.82rem" }}>
            <span>Créer mon invitation</span>
            <ArrowRight size={18} strokeWidth={1.75} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
          </Link>
          <Link href="/invitations" className="btn-lux-light w-full sm:w-auto" style={{ padding: "1.15rem 2.3rem", fontSize: "0.82rem" }}>
            Voir les modèles
          </Link>
        </motion.div>

        <motion.p {...fade(0.44, 6)} style={{ marginTop: "1.2rem", fontSize: "0.88rem", color: "#6b5434" }}>
          5 minutes · dès <strong style={{ color: "#22160d", fontWeight: 600 }}>7 500 F</strong> · sans abonnement
        </motion.p>

        {/* Bulles « stories » : entrer par l'événement */}
        {bubbles.length > 0 && (
          <motion.div {...fade(0.52, 8)} className="w-full" style={{ marginTop: "clamp(2.5rem, 6vh, 3.5rem)" }}>
            <p className="font-serif italic" style={{ fontSize: "clamp(1.2rem, 3vw, 1.45rem)", color: "#22160d" }}>
              Pour quel événement ?
            </p>
            <nav
              aria-label="Choisir un type d'événement"
              className="flex justify-start sm:justify-center overflow-x-auto no-scrollbar"
              style={{ marginTop: "1.1rem", gap: "clamp(0.9rem, 2.5vw, 1.5rem)", padding: "0.35rem 0.25rem 0.5rem" }}
            >
              {bubbles.map((b, i) => (
                <Link key={b.label} href={b.href} className="group flex flex-col items-center shrink-0" style={{ gap: "0.5rem" }}>
                  <span className="story-ring transition-transform duration-300 group-hover:-translate-y-1" style={{ animationDelay: `${-i * 1.3}s` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={b.image} alt="" loading="lazy" />
                  </span>
                  <span style={{ fontSize: "0.78rem", fontWeight: 500, color: "#4a3d30" }}>{b.label}</span>
                </Link>
              ))}
            </nav>
          </motion.div>
        )}
      </div>
    </section>
  );
}
