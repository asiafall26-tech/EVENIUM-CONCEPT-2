"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ChevronDown, Sparkles } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export default function HeroEvents() {
  const fade = (delay: number, y = 12) => ({
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.72, delay, ease: EASE },
  });

  return (
    <section
      className="bg-silk relative w-full flex flex-col items-center justify-between overflow-hidden"
      style={{
        backgroundColor: "#f8efe2",
        minHeight: "calc(100svh - 4rem)",
        paddingTop: "clamp(2.25rem, 5.5vh, 4.25rem)",
        paddingBottom: "clamp(2.25rem, 5vh, 3.5rem)",
        paddingLeft: "clamp(1.25rem, 4vw, 2.5rem)",
        paddingRight: "clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      {/* Haut : Badge placé haut dès l'ouverture */}
      <motion.span
        {...fade(0.05, 6)}
        className="relative z-10 inline-flex items-center gap-2 rounded-full bg-white/90 border border-[#d9c08c]/65 font-semibold uppercase shadow-xs"
        style={{
          color: "#8f6f33",
          padding: "0.58rem 1.45rem",
          fontSize: "0.7rem",
          letterSpacing: "0.26em",
        }}
      >
        <Sparkles size={13} style={{ color: "#b8924a" }} />
        <span>L&apos;élite de l&apos;événementiel</span>
      </motion.span>

      {/* Centre : Composition grand format équilibrée */}
      <div
        className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center text-center"
        style={{
          marginTop: "clamp(2.5rem, 6vh, 4rem)",
          marginBottom: "clamp(2.5rem, 6vh, 4rem)",
        }}
      >
        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.12, ease: EASE }}
          className="font-display not-italic font-normal tracking-[-0.02em] hero-shimmer"
          style={{
            fontSize: "clamp(4.75rem, 13vw, 9.5rem)",
            lineHeight: 0.94,
          }}
        >
          Evenium
        </motion.h1>

        {/* Filet doré fin */}
        <motion.div
          {...fade(0.22, 4)}
          aria-hidden="true"
          style={{
            width: "64px",
            height: "1px",
            marginTop: "clamp(1.75rem, 3.8vh, 2.5rem)",
            marginBottom: "clamp(1.75rem, 3.8vh, 2.5rem)",
            background: "linear-gradient(90deg, transparent, #c9a45e, transparent)",
          }}
        />

        {/* Accroche éditoriale grand format */}
        <motion.p
          {...fade(0.28, 10)}
          className="font-serif italic font-normal max-w-2xl"
          style={{
            fontSize: "clamp(1.6rem, 4.2vw, 2.9rem)",
            lineHeight: 1.28,
            color: "#22160d",
          }}
        >
          Il y a des jours qu&apos;on attend toute une vie.
          <span
            className="block not-italic font-serif"
            style={{
              marginTop: "0.45rem",
              color: "#8f6f33",
            }}
          >
            Annoncez-les comme il se doit.
          </span>
        </motion.p>

        {/* Boutons d'action amples */}
        <motion.div
          {...fade(0.4, 10)}
          className="flex flex-col sm:flex-row items-center justify-center w-full sm:w-auto"
          style={{
            marginTop: "clamp(2.5rem, 5.5vh, 3.75rem)",
            gap: "1rem",
          }}
        >
          <Link
            href="/create"
            className="btn-lux w-full sm:w-auto group"
            style={{
              padding: "1.15rem 2.5rem",
              fontSize: "0.82rem",
            }}
          >
            <span>Créer mon invitation</span>
            <ArrowRight
              size={17}
              strokeWidth={1.75}
              className="text-[#f0d999] transition-transform group-hover:translate-x-1"
            />
          </Link>
          <Link
            href="/invitations"
            className="btn-lux-light w-full sm:w-auto"
            style={{
              padding: "1.15rem 2.35rem",
              fontSize: "0.82rem",
            }}
          >
            Voir la collection
          </Link>
        </motion.div>
      </div>

      {/* Bas : Indicateur discret de défilement */}
      <motion.div
        {...fade(0.55, 6)}
        aria-hidden="true"
        className="relative z-10 flex flex-col items-center"
        style={{ gap: "0.3rem", color: "#9c7e42" }}
      >
        <span
          style={{
            fontSize: "0.64rem",
            fontWeight: 600,
            letterSpacing: "0.26em",
            textTransform: "uppercase",
          }}
        >
          Découvrir
        </span>
        <ChevronDown size={15} strokeWidth={1.6} />
      </motion.div>
    </section>
  );
}
