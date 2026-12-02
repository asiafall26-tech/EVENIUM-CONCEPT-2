"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";

const PREMIUM_FEATURES = {
  animee: [
    "Invitation animée avec musique",
    "Suivi des réponses (RSVP) en direct",
    "Livre d'or & vœux des invités",
    "Espace organisateur inclus",
    "Partage WhatsApp illimité",
  ],
  carte: [
    "Carte digitale haute définition",
    "Suivi des réponses (RSVP) en direct",
    "Livre d'or & vœux des invités",
    "Espace organisateur inclus",
    "Partage WhatsApp illimité",
  ],
};

export default function PricingSection() {
  const [activeTab, setActiveTab] = useState<"events" | "express">("events");
  const [invitationType, setInvitationType] = useState<"carte" | "animee">("animee");

  const price = invitationType === "animee" ? "10 000" : "7 500";

  return (
    <section
      id="tarifs"
      className="relative overflow-hidden"
      style={{
        backgroundColor: "#fbf6ee",
        padding: "clamp(4.5rem, 8vw, 7rem) clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      <div className="relative max-w-7xl mx-auto">
        {/* En-tête court et grand format */}
        <div
          className="text-center max-w-3xl mx-auto"
          style={{ marginBottom: "clamp(2.25rem, 4.5vw, 3.5rem)" }}
        >
          <p
            className="font-semibold uppercase"
            style={{
              color: "#8f6f33",
              fontSize: "0.72rem",
              letterSpacing: "0.28em",
              marginBottom: "0.85rem",
            }}
          >
            Tarifs
          </p>
          <h2
            className="font-serif not-italic"
            style={{
              color: "#1d120a",
              fontSize: "clamp(2.15rem, 5vw, 3.6rem)",
              lineHeight: 1.1,
              marginBottom: "1.75rem",
            }}
          >
            Paiement <span className="italic text-gold-foil font-normal">unique</span>
          </h2>

          {/* Sélecteur de service */}
          <div
            className="bg-white border border-[#e4d8c4] rounded-2xl sm:rounded-full inline-flex flex-col sm:flex-row gap-1 shadow-sm"
            style={{ padding: "0.35rem" }}
          >
            <button
              type="button"
              onClick={() => setActiveTab("events")}
              className="rounded-xl sm:rounded-full font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              style={{
                padding: "0.75rem 1.4rem",
                fontSize: "0.82rem",
                ...(activeTab === "events"
                  ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                  : { color: "#3d3126" }),
              }}
            >
              <span>🎉</span>
              <span>Invitations</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("express")}
              className="rounded-xl sm:rounded-full font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              style={{
                padding: "0.75rem 1.4rem",
                fontSize: "0.82rem",
                ...(activeTab === "express"
                  ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                  : { color: "#3d3126" }),
              }}
            >
              <span>🎁 Vœux, 💌 Mots doux &amp; ❤️ Couple</span>
            </button>
          </div>
        </div>

        {/* ─────────────── ONGLET 1 : FORMULE PREMIUM UNIQUE ─────────────── */}
        {activeTab === "events" && (
          <div className="animate-in fade-in duration-300">
            <div className="text-center" style={{ marginBottom: "2rem" }}>
              <div
                className="bg-white border border-[#e4d8c4] rounded-full inline-flex shadow-xs"
                style={{ padding: "0.35rem" }}
              >
                <button
                  type="button"
                  onClick={() => setInvitationType("animee")}
                  className="rounded-full font-bold transition-all cursor-pointer"
                  style={{
                    padding: "0.55rem 1.15rem",
                    fontSize: "0.78rem",
                    ...(invitationType === "animee"
                      ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                      : { color: "#4f4134" }),
                  }}
                >
                  🎬 Animée · Musique
                </button>
                <button
                  type="button"
                  onClick={() => setInvitationType("carte")}
                  className="rounded-full font-bold transition-all cursor-pointer"
                  style={{
                    padding: "0.55rem 1.15rem",
                    fontSize: "0.78rem",
                    ...(invitationType === "carte"
                      ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                      : { color: "#4f4134" }),
                  }}
                >
                  📜 Statique · Sans son
                </button>
              </div>
            </div>

            {/* Grande carte centrée : Formule Premium */}
            <div className="max-w-2xl mx-auto">
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="card-lux flex flex-col justify-between"
                style={{
                  padding: "clamp(1.85rem, 4vw, 3.25rem)",
                  borderRadius: "1.75rem",
                }}
              >
                <div>
                  <div
                    className="flex items-center justify-between flex-wrap"
                    style={{ gap: "0.75rem", marginBottom: "1.4rem" }}
                  >
                    <h3
                      className="font-serif font-bold"
                      style={{
                        color: "#1d120a",
                        fontSize: "clamp(1.75rem, 4vw, 2.3rem)",
                        lineHeight: 1.15,
                      }}
                    >
                      Formule Premium
                    </h3>
                    <span
                      className="font-bold uppercase rounded-full"
                      style={{
                        backgroundColor: "#1f150e",
                        color: "#f5dfaa",
                        fontSize: "0.68rem",
                        letterSpacing: "0.14em",
                        padding: "0.45rem 0.95rem",
                      }}
                    >
                      Invitation + RSVP
                    </span>
                  </div>

                  <div
                    className="flex items-baseline flex-wrap"
                    style={{
                      gap: "0.65rem",
                      marginBottom: "1.75rem",
                      paddingBottom: "1.5rem",
                      borderBottom: "1px solid #e8dcc7",
                    }}
                  >
                    <span
                      className="font-serif font-bold tracking-tight"
                      style={{
                        color: "#1d120a",
                        fontSize: "clamp(2.5rem, 6.5vw, 3.6rem)",
                        lineHeight: 1.05,
                      }}
                    >
                      {price}
                    </span>
                    <span style={{ color: "#6e6255", fontSize: "0.92rem", fontWeight: 500 }}>
                      FCFA / événement
                    </span>
                  </div>

                  <ul
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.95rem",
                      marginBottom: "2.25rem",
                    }}
                  >
                    {PREMIUM_FEATURES[invitationType].map((label) => (
                      <li key={label} className="flex items-center" style={{ gap: "0.85rem" }}>
                        <CheckCircle2 size={19} style={{ color: "#b8924a" }} className="shrink-0" />
                        <span style={{ color: "#2b2118", fontSize: "1rem", fontWeight: 500 }}>
                          {label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/create"
                  className="btn-lux w-full group"
                  style={{
                    padding: "1.05rem 1.75rem",
                    fontSize: "0.78rem",
                  }}
                >
                  <span>Choisir Premium ({price} F)</span>
                  <ArrowRight size={16} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
                </Link>
              </motion.div>
            </div>
          </div>
        )}

        {/* ─────────────── ONGLET 2 : VŒUX, MOTS DOUX & COUPLE ─────────────── */}
        {activeTab === "express" && (
          <div className="animate-in fade-in duration-300">
            <div
              className="grid grid-cols-1 md:grid-cols-3 items-stretch"
              style={{ gap: "clamp(1.25rem, 2.5vw, 2rem)" }}
            >
              {/* 1. MOTS DOUX */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="rounded-3xl bg-white shadow-md flex flex-col justify-between"
                style={{
                  padding: "clamp(1.75rem, 3.5vw, 2.5rem)",
                  minHeight: "330px",
                  border: "1px solid #f0e4d2",
                }}
              >
                <div>
                  <span style={{ fontSize: "1.85rem", marginBottom: "0.9rem", display: "block" }}>💌</span>
                  <h3
                    className="font-serif font-bold"
                    style={{ color: "#1d120a", fontSize: "1.6rem", marginBottom: "0.9rem" }}
                  >
                    Mots doux
                  </h3>
                  <div
                    className="flex items-baseline"
                    style={{
                      gap: "0.45rem",
                      marginBottom: "1.4rem",
                      paddingBottom: "1.1rem",
                      borderBottom: "1px solid #f4ece2",
                    }}
                  >
                    <span className="font-serif font-bold" style={{ fontSize: "2.25rem", color: "#9e1b23", lineHeight: 1.05 }}>
                      1 000
                    </span>
                    <span style={{ fontSize: "0.78rem", fontWeight: 500, color: "#737373" }}>FCFA</span>
                  </div>
                  <ul
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.75rem",
                      marginBottom: "1.75rem",
                      fontSize: "0.92rem",
                      color: "#4a3d30",
                    }}
                  >
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#d62828" }} className="shrink-0" />
                      <span>Lettre scellée &amp; musique</span>
                    </li>
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#d62828" }} className="shrink-0" />
                      <span>Message WhatsApp inclus</span>
                    </li>
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#d62828" }} className="shrink-0" />
                      <span>Lien direct en 1 clic</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/create?category=Couple"
                  className="w-full rounded-full font-semibold tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer"
                  style={{
                    backgroundColor: "#9e1b23",
                    color: "#ffffff",
                    padding: "0.95rem 1.5rem",
                    fontSize: "0.8rem",
                  }}
                >
                  <span>Créer (1 000 F)</span>
                  <ArrowRight size={15} />
                </Link>
              </motion.div>

              {/* 2. VŒUX */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="card-lux flex flex-col justify-between"
                style={{
                  padding: "clamp(1.75rem, 3.5vw, 2.5rem)",
                  minHeight: "330px",
                  borderRadius: "1.5rem",
                }}
              >
                <div>
                  <span style={{ fontSize: "1.85rem", marginBottom: "0.9rem", display: "block" }}>🎁</span>
                  <h3
                    className="font-serif font-bold"
                    style={{ color: "#1d120a", fontSize: "1.6rem", marginBottom: "0.9rem" }}
                  >
                    Vœux
                  </h3>
                  <div
                    className="flex items-baseline"
                    style={{
                      gap: "0.45rem",
                      marginBottom: "1.4rem",
                      paddingBottom: "1.1rem",
                      borderBottom: "1px solid #e8dcc7",
                    }}
                  >
                    <span className="font-serif font-bold" style={{ fontSize: "2.25rem", color: "#1d120a", lineHeight: 1.05 }}>
                      2 000
                    </span>
                    <span style={{ fontSize: "0.78rem", fontWeight: 500, color: "#737373" }}>FCFA</span>
                  </div>
                  <ul
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.75rem",
                      marginBottom: "1.75rem",
                      fontSize: "0.92rem",
                      color: "#4a3d30",
                    }}
                  >
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#b8924a" }} className="shrink-0" />
                      <span>Carte animée &amp; musique</span>
                    </li>
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#b8924a" }} className="shrink-0" />
                      <span>Message WhatsApp inclus</span>
                    </li>
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#b8924a" }} className="shrink-0" />
                      <span>Partage instantané</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/create?category=Vœux"
                  className="btn-lux w-full"
                  style={{ padding: "0.95rem 1.5rem", fontSize: "0.8rem" }}
                >
                  <span>Créer (2 000 F)</span>
                  <ArrowRight size={15} className="text-[#f0d999]" />
                </Link>
              </motion.div>

              {/* 3. COUPLE */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="rounded-3xl text-white shadow-xl flex flex-col justify-between"
                style={{
                  padding: "clamp(1.75rem, 3.5vw, 2.5rem)",
                  minHeight: "330px",
                  background: "linear-gradient(180deg, #2a171b 0%, #140b0d 100%)",
                  border: "1px solid rgba(214, 40, 40, 0.45)",
                  color: "#ffffff",
                }}
              >
                <div>
                  <span style={{ fontSize: "1.85rem", marginBottom: "0.9rem", display: "block" }}>❤️</span>
                  <h3
                    className="font-serif font-bold"
                    style={{ color: "#fed7aa", fontSize: "1.6rem", marginBottom: "0.9rem" }}
                  >
                    Espace Couple
                  </h3>
                  <div
                    className="flex items-baseline"
                    style={{
                      gap: "0.45rem",
                      marginBottom: "1.4rem",
                      paddingBottom: "1.1rem",
                      borderBottom: "1px solid rgba(255,255,255,0.12)",
                    }}
                  >
                    <span className="font-serif font-bold" style={{ fontSize: "2.25rem", color: "#ffffff", lineHeight: 1.05 }}>
                      4 000
                    </span>
                    <span style={{ fontSize: "0.78rem", fontWeight: 500, color: "rgba(255,255,255,0.65)" }}>
                      FCFA
                    </span>
                  </div>
                  <ul
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.75rem",
                      marginBottom: "1.75rem",
                      fontSize: "0.92rem",
                      color: "rgba(255,255,255,0.88)",
                    }}
                  >
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#f43f5e" }} className="shrink-0" />
                      <span>Invitation secrète à deux</span>
                    </li>
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#f43f5e" }} className="shrink-0" />
                      <span>Date, lieu &amp; dress-code</span>
                    </li>
                    <li className="flex items-center" style={{ gap: "0.65rem" }}>
                      <CheckCircle2 size={16} style={{ color: "#f43f5e" }} className="shrink-0" />
                      <span>Confirmation &amp; musique</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/create?category=Couple"
                  className="w-full rounded-full font-semibold tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
                  style={{
                    background: "linear-gradient(90deg, #e63946, #b91c1c)",
                    color: "#ffffff",
                    padding: "0.95rem 1.5rem",
                    fontSize: "0.8rem",
                  }}
                >
                  <span>Créer (4 000 F)</span>
                  <ArrowRight size={15} />
                </Link>
              </motion.div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
