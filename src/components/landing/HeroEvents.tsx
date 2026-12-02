"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export default function HeroEvents() {
  const fade = (delay: number, y = 12) => ({
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.72, delay, ease: EASE },
  });

  return (
    <section
      className="bg-silk relative w-full flex flex-col items-center justify-start overflow-hidden"
      style={{
        backgroundColor: "#f8efe2",
        paddingTop: "clamp(2.25rem, 6vh, 4.5rem)",
        paddingBottom: "clamp(3.75rem, 8vh, 6rem)",
        paddingLeft: "clamp(1.25rem, 4vw, 2.5rem)",
        paddingRight: "clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      <div className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center text-center">
        {/* Badge placé haut et bien mis en valeur */}
        <motion.span
          {...fade(0.05, 6)}
          className="inline-flex items-center gap-2 rounded-full bg-white/90 border border-[#d9c08c]/65 font-semibold uppercase shadow-xs"
          style={{
            color: "#8f6f33",
            padding: "0.52rem 1.35rem",
            fontSize: "0.68rem",
            letterSpacing: "0.26em",
          }}
        >
          <Sparkles size={12} style={{ color: "#b8924a" }} />
          <span>L&apos;élite de l&apos;événementiel</span>
        </motion.span>

        {/* Titre signature */}
        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.12, ease: EASE }}
          className="font-display not-italic font-normal tracking-[-0.02em] hero-shimmer"
          style={{
            marginTop: "clamp(1.75rem, 4vh, 2.75rem)",
            fontSize: "clamp(4.2rem, 11vw, 8.5rem)",
            lineHeight: 0.94,
          }}
        >
          Evenium
        </motion.h1>

        {/* Filet doré ultra-fin de séparation */}
        <motion.div
          {...fade(0.22, 4)}
          aria-hidden="true"
          style={{
            width: "56px",
            height: "1px",
            marginTop: "clamp(1.4rem, 3vh, 2rem)",
            marginBottom: "clamp(1.4rem, 3vh, 2rem)",
            background: "linear-gradient(90deg, transparent, #c9a45e, transparent)",
          }}
        />

        {/* Accroche éditoriale */}
        <motion.p
          {...fade(0.28, 10)}
          className="font-serif italic font-normal max-w-2xl"
          style={{
            fontSize: "clamp(1.4rem, 3.6vw, 2.55rem)",
            lineHeight: 1.3,
            color: "#22160d",
          }}
        >
          Il y a des jours qu&apos;on attend toute une vie.
          <span
            className="block not-italic font-serif"
            style={{
              marginTop: "0.4rem",
              color: "#8f6f33",
            }}
          >
            Annoncez-les comme il se doit.
          </span>
        </motion.p>

        {/* Boutons d'action équilibrés */}
        <motion.div
          {...fade(0.4, 10)}
          className="flex flex-col sm:flex-row items-center justify-center w-full sm:w-auto"
          style={{
            marginTop: "clamp(2.25rem, 5vh, 3.25rem)",
            gap: "0.85rem",
          }}
        >
          <Link
            href="/create"
            className="btn-lux w-full sm:w-auto group"
            style={{
              padding: "1.05rem 2.3rem",
              fontSize: "0.78rem",
            }}
          >
            <span>Créer mon invitation</span>
            <ArrowRight
              size={16}
              strokeWidth={1.75}
              className="text-[#f0d999] transition-transform group-hover:translate-x-1"
            />
          </Link>
          <Link
            href="/invitations"
            className="btn-lux-light w-full sm:w-auto"
            style={{
              padding: "1.05rem 2.15rem",
              fontSize: "0.78rem",
            }}
          >
            Voir la collection
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
