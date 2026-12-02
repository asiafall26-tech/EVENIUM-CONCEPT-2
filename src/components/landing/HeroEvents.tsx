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
      style={{
        backgroundColor: "#f8efe2",
        padding: "clamp(4.5rem, 9vw, 7rem) clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      <div className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center text-center">
        <motion.span
          {...fade(0.05, 6)}
          className="inline-flex items-center gap-2 rounded-full bg-white/85 border border-[#d9c08c]/55 font-semibold uppercase shadow-xs"
          style={{
            color: "#8f6f33",
            padding: "0.5rem 1.25rem",
            fontSize: "0.7rem",
            letterSpacing: "0.24em",
          }}
        >
          <Sparkles size={13} style={{ color: "#b8924a" }} />
          <span>L&apos;élite de l&apos;événementiel</span>
        </motion.span>

        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.14, ease: EASE }}
          className="font-display not-italic font-normal tracking-[-0.02em] hero-shimmer"
          style={{
            marginTop: "1.75rem",
            fontSize: "clamp(4.2rem, 11vw, 8.75rem)",
            lineHeight: 0.94,
          }}
        >
          Evenium
        </motion.h1>

        <motion.p
          {...fade(0.3, 12)}
          className="font-serif italic font-normal max-w-2xl"
          style={{
            marginTop: "clamp(1.5rem, 3.5vw, 2.25rem)",
            fontSize: "clamp(1.45rem, 3.6vw, 2.65rem)",
            lineHeight: 1.28,
            color: "#22160d",
          }}
        >
          Il y a des jours qu&apos;on attend toute une vie.
          <span
            className="block not-italic font-serif"
            style={{
              marginTop: "0.35rem",
              color: "#8f6f33",
            }}
          >
            Annoncez-les comme il se doit.
          </span>
        </motion.p>

        <motion.div
          {...fade(0.45, 10)}
          className="flex flex-col sm:flex-row items-center justify-center w-full sm:w-auto"
          style={{
            marginTop: "clamp(2.25rem, 5vw, 3.25rem)",
            gap: "0.9rem",
          }}
        >
          <Link
            href="/create"
            className="btn-lux w-full sm:w-auto group"
            style={{
              padding: "1.05rem 2.25rem",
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
              padding: "1.05rem 2.1rem",
              fontSize: "0.78rem",
            }}
          >
            Voir les modèles
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
