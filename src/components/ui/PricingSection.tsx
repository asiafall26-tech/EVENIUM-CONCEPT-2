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
    <section id="tarifs" className="relative py-28 sm:py-36 px-5 sm:px-8 lg:px-10 bg-[#fbf6ee] overflow-hidden">
      <div className="relative max-w-7xl mx-auto">
        {/* En-tête court et grand format */}
        <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
          <p
            className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.28em] mb-4"
            style={{ color: "#8f6f33" }}
          >
            Tarifs
          </p>
          <h2
            className="font-serif not-italic text-4xl sm:text-5xl md:text-6xl leading-[1.1] mb-8"
            style={{ color: "#1d120a" }}
          >
            Paiement <span className="italic text-gold-foil font-normal">unique</span>
          </h2>

          {/* Sélecteur de service */}
          <div className="bg-white border border-[#e4d8c4] p-1.5 rounded-2xl sm:rounded-full inline-flex flex-col sm:flex-row gap-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab("events")}
              className="px-6 py-3 rounded-xl sm:rounded-full text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              style={
                activeTab === "events"
                  ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                  : { color: "#3d3126" }
              }
            >
              <span>🎉</span>
              <span>Invitations</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("express")}
              className="px-6 py-3 rounded-xl sm:rounded-full text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              style={
                activeTab === "express"
                  ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                  : { color: "#3d3126" }
              }
            >
              <span>🎁 Vœux, 💌 Mots doux &amp; ❤️ Couple</span>
            </button>
          </div>
        </div>

        {/* ─────────────── ONGLET 1 : FORMULE PREMIUM UNIQUE ─────────────── */}
        {activeTab === "events" && (
          <div className="animate-in fade-in duration-300">
            <div className="text-center mb-10">
              <div className="bg-white border border-[#e4d8c4] p-1.5 rounded-full inline-flex shadow-xs">
                <button
                  type="button"
                  onClick={() => setInvitationType("animee")}
                  className="px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer"
                  style={
                    invitationType === "animee"
                      ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                      : { color: "#4f4134" }
                  }
                >
                  🎬 Animée · Musique
                </button>
                <button
                  type="button"
                  onClick={() => setInvitationType("carte")}
                  className="px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer"
                  style={
                    invitationType === "carte"
                      ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                      : { color: "#4f4134" }
                  }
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
                className="card-lux p-9 sm:p-12 lg:p-14 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
                    <h3 className="font-serif text-3xl sm:text-4xl font-bold" style={{ color: "#1d120a" }}>
                      Formule Premium
                    </h3>
                    <span
                      className="text-[11px] font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-full"
                      style={{ backgroundColor: "#1f150e", color: "#f5dfaa" }}
                    >
                      Invitation + RSVP
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2.5 mb-8 pb-7 border-b border-[#e8dcc7]">
                    <span className="text-5xl sm:text-6xl font-serif font-bold tracking-tight" style={{ color: "#1d120a" }}>
                      {price}
                    </span>
                    <span className="text-sm font-medium" style={{ color: "#6e6255" }}>
                      FCFA / événement
                    </span>
                  </div>

                  <ul className="space-y-4 mb-10">
                    {PREMIUM_FEATURES[invitationType].map((label) => (
                      <li key={label} className="flex items-center gap-3.5">
                        <CheckCircle2 size={19} className="text-[#b8924a] shrink-0" />
                        <span className="text-base font-medium" style={{ color: "#2b2118" }}>
                          {label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/create"
                  className="btn-lux w-full py-4 sm:py-5 px-8 text-xs sm:text-sm group"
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
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch">
              {/* 1. MOTS DOUX */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="rounded-3xl bg-white p-8 sm:p-10 shadow-md flex flex-col justify-between min-h-[340px]"
              >
                <div>
                  <span className="text-3xl mb-4 block">💌</span>
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold mb-4" style={{ color: "#1d120a" }}>
                    Mots doux
                  </h3>
                  <div className="flex items-baseline gap-1.5 mb-6 pb-5 border-b border-[#f4ece2]">
                    <span className="text-4xl font-serif font-bold text-[#9e1b23]">1 000</span>
                    <span className="text-xs font-medium text-gray-500">FCFA</span>
                  </div>
                  <ul className="space-y-3 mb-8 text-sm" style={{ color: "#4a3d30" }}>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#d62828] shrink-0" />
                      <span>Lettre scellée &amp; musique</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#d62828] shrink-0" />
                      <span>Message WhatsApp inclus</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#d62828] shrink-0" />
                      <span>Lien direct en 1 clic</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/create?category=Couple"
                  className="w-full py-4 rounded-full font-semibold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer"
                  style={{ backgroundColor: "#9e1b23", color: "#ffffff" }}
                >
                  <span>Créer (1 000 F)</span>
                  <ArrowRight size={15} />
                </Link>
              </motion.div>

              {/* 2. VŒUX */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="card-lux p-8 sm:p-10 flex flex-col justify-between min-h-[340px]"
              >
                <div>
                  <span className="text-3xl mb-4 block">🎁</span>
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold mb-4" style={{ color: "#1d120a" }}>
                    Vœux
                  </h3>
                  <div className="flex items-baseline gap-1.5 mb-6 pb-5 border-b border-[#e8dcc7]">
                    <span className="text-4xl font-serif font-bold" style={{ color: "#1d120a" }}>2 000</span>
                    <span className="text-xs font-medium text-gray-500">FCFA</span>
                  </div>
                  <ul className="space-y-3 mb-8 text-sm" style={{ color: "#4a3d30" }}>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#b8924a] shrink-0" />
                      <span>Carte animée &amp; musique</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#b8924a] shrink-0" />
                      <span>Message WhatsApp inclus</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#b8924a] shrink-0" />
                      <span>Partage instantané</span>
                    </li>
                  </ul>
                </div>
                <Link href="/create?category=Vœux" className="btn-lux w-full py-4 text-xs sm:text-sm">
                  <span>Créer (2 000 F)</span>
                  <ArrowRight size={15} className="text-[#f0d999]" />
                </Link>
              </motion.div>

              {/* 3. COUPLE */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="rounded-3xl p-8 sm:p-10 text-white shadow-xl flex flex-col justify-between min-h-[340px]"
                style={{
                  background: "linear-gradient(180deg, #2a171b 0%, #140b0d 100%)",
                  border: "1px solid rgba(214, 40, 40, 0.45)",
                  color: "#ffffff",
                }}
              >
                <div>
                  <span className="text-3xl mb-4 block">❤️</span>
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold mb-4" style={{ color: "#fed7aa" }}>
                    Espace Couple
                  </h3>
                  <div className="flex items-baseline gap-1.5 mb-6 pb-5 border-b border-white/10">
                    <span className="text-4xl font-serif font-bold text-white">4 000</span>
                    <span className="text-xs font-medium" style={{ color: "rgba(255,255,255,0.65)" }}>
                      FCFA
                    </span>
                  </div>
                  <ul className="space-y-3 mb-8 text-sm" style={{ color: "rgba(255,255,255,0.88)" }}>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#f43f5e] shrink-0" />
                      <span>Invitation secrète à deux</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#f43f5e] shrink-0" />
                      <span>Date, lieu &amp; dress-code</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle2 size={16} className="text-[#f43f5e] shrink-0" />
                      <span>Confirmation &amp; musique</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/create?category=Couple"
                  className="w-full py-4 rounded-full font-semibold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
                  style={{ background: "linear-gradient(90deg, #e63946, #b91c1c)", color: "#ffffff" }}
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
