"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ChevronDown, Sparkles } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

export interface HeroBubble {
  label: string;
  href: string;
  image: string;
}

export default function HeroEvents({ bubbles = [] }: { bubbles?: HeroBubble[] }) {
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
        backgroundImage:
          "radial-gradient(ellipse 75% 50% at 50% 35%, rgba(255, 245, 224, 0.95), transparent 72%), radial-gradient(ellipse 70% 45% at 50% 100%, rgba(226, 200, 154, 0.45), transparent 70%), linear-gradient(180deg, #faf3e8 0%, #f6ebdb 55%, #f1e2cb 100%)",
        minHeight: "max(760px, 92vh)",
        paddingTop: "clamp(2.5rem, 6vh, 4.5rem)",
        paddingBottom: "clamp(2.75rem, 6vh, 4rem)",
        paddingLeft: "clamp(1.25rem, 4vw, 2.5rem)",
        paddingRight: "clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      {/* Haut : Badge placé haut dès l'ouverture */}
      <motion.span
        {...fade(0.05, 6)}
        className="relative z-10 inline-flex items-center gap-2 rounded-full bg-white/90 border border-[#d9c08c]/70 font-semibold uppercase shadow-xs"
        style={{
          color: "#8f6f33",
          padding: "0.65rem 1.6rem",
          fontSize: "0.74rem",
          letterSpacing: "0.26em",
        }}
      >
        <Sparkles size={14} style={{ color: "#b8924a" }} />
        <span>Invitations digitales</span>
      </motion.span>

      {/* Centre : Composition grand format majestueuse */}
      <div
        className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center text-center"
        style={{
          marginTop: "clamp(2.25rem, 5vh, 4rem)",
          marginBottom: "clamp(2.25rem, 5vh, 4rem)",
        }}
      >
        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.12, ease: EASE }}
          className="font-display not-italic font-normal tracking-[-0.02em] hero-shimmer"
          style={{
            fontSize: "clamp(4rem, 12vw, 7.25rem)",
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
            width: "76px",
            height: "1px",
            marginTop: "clamp(1.5rem, 3.5vh, 2.5rem)",
            marginBottom: "clamp(1.5rem, 3.5vh, 2.5rem)",
            background: "linear-gradient(90deg, transparent, #c9a45e, transparent)",
          }}
        />

        {/* Accroche éditoriale grand format */}
        <motion.p
          {...fade(0.28, 10)}
          className="font-serif italic font-normal max-w-3xl"
          style={{
            fontSize: "clamp(1.7rem, 5vw, 3.1rem)",
            lineHeight: 1.3,
            color: "#22160d",
          }}
        >
          Il y a des jours qu&apos;on attend toute une vie.
          <span
            className="block not-italic font-serif"
            style={{
              marginTop: "0.55rem",
              color: "#8f6f33",
            }}
          >
            Annoncez-les comme il se doit.
          </span>
        </motion.p>

        {/* Boutons d'action grand format */}
        <motion.div
          {...fade(0.4, 10)}
          className="flex flex-col sm:flex-row items-center justify-center w-full sm:w-auto"
          style={{
            marginTop: "clamp(2.5rem, 5.5vh, 3.75rem)",
            gap: "1.1rem",
          }}
        >
          <Link
            href="/create"
            className="btn-lux w-full sm:w-auto group"
            style={{
              padding: "1.22rem 2.65rem",
              fontSize: "0.84rem",
            }}
          >
            <span>Créer mon invitation</span>
            <ArrowRight
              size={18}
              strokeWidth={1.75}
              className="text-[#f0d999] transition-transform group-hover:translate-x-1"
            />
          </Link>
          <Link
            href="/invitations"
            className="btn-lux-light w-full sm:w-auto"
            style={{
              padding: "1.22rem 2.45rem",
              fontSize: "0.84rem",
            }}
          >
            Voir la collection
          </Link>
        </motion.div>

        {/* Promesse : délai, prix et ce qui est inclus */}
        <motion.p
          {...fade(0.48, 6)}
          className="text-center"
          style={{ marginTop: "1.4rem", fontSize: "0.92rem", lineHeight: 1.6, color: "#6b5434" }}
        >
          Prête en <strong style={{ color: "#22160d", fontWeight: 600 }}>5 minutes</strong> · à partir de{" "}
          <strong style={{ color: "#22160d", fontWeight: 600 }}>7 500 F CFA</strong>
          <span className="block" style={{ fontSize: "0.82rem", color: "#8f6f33" }}>
            Musique, photos et suivi des réponses inclus
          </span>
        </motion.p>

        {/* Bulles d'événements : accès direct à la collection filtrée */}
        {bubbles.length > 0 && (
          <motion.nav
            {...fade(0.56, 8)}
            aria-label="Choisir un type d'événement"
            className="w-full flex justify-start sm:justify-center overflow-x-auto no-scrollbar"
            style={{ marginTop: "clamp(2rem, 4.5vh, 2.75rem)", gap: "clamp(0.9rem, 2.5vw, 1.6rem)", paddingBottom: "0.25rem" }}
          >
            {bubbles.map((b) => (
              <Link key={b.label} href={b.href} className="group flex flex-col items-center shrink-0" style={{ gap: "0.5rem" }}>
                <span
                  className="block rounded-full overflow-hidden transition-transform duration-300 group-hover:-translate-y-1"
                  style={{
                    width: "clamp(4.1rem, 13vw, 5rem)",
                    height: "clamp(4.1rem, 13vw, 5rem)",
                    padding: "3px",
                    background: "linear-gradient(135deg, #f3dfaa 0%, #b8924a 50%, #8f6f33 100%)",
                    boxShadow: "0 10px 22px -12px rgba(143, 111, 51, 0.6)",
                  }}
                >
                  <span className="block w-full h-full rounded-full overflow-hidden" style={{ border: "2px solid #fbf6ee" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={b.image} alt="" className="w-full h-full object-cover" loading="lazy" />
                  </span>
                </span>
                <span style={{ fontSize: "0.78rem", fontWeight: 500, color: "#4a3d30" }}>{b.label}</span>
              </Link>
            ))}
          </motion.nav>
        )}
      </div>

      {/* Bas : Indicateur discret de défilement */}
      <motion.div
        {...fade(0.55, 6)}
        aria-hidden="true"
        className={`relative z-10 flex-col items-center ${bubbles.length ? "hidden" : "flex"}`}
        style={{ gap: "0.35rem", color: "#9c7e42" }}
      >
        <span
          style={{
            fontSize: "0.68rem",
            fontWeight: 600,
            letterSpacing: "0.26em",
            textTransform: "uppercase",
          }}
        >
          Découvrir
        </span>
        <ChevronDown size={16} strokeWidth={1.6} />
      </motion.div>
    </section>
  );
}
