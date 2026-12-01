"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";

interface FeatureItem {
  title: string;
  desc: string;
}

const PREMIUM_FORMULA = {
  name: "Formule Premium",
  tagline: {
    carte: "L'élégance de la carte digitale épurée & le suivi complet des réponses de vos invités.",
    animee: "L'art de l'invitation animée avec musique & le suivi complet des réponses de vos invités.",
  },
  prices: {
    carte: "7 500",
    animee: "10 000",
  },
  features: {
    animee: [
      {
        title: "Faire-part immersif animé haute couture",
        desc: "Design animé personnalisé avec musique d'ambiance, ouverture élégante, effets et galerie photos.",
      },
      {
        title: "Suivi des confirmations (RSVP) en direct",
        desc: "Collecte instantanée des présences, accompagnants et réponses de vos convives sur votre espace.",
      },
      {
        title: "Livre d'or digital & Réponses en 1 clic",
        desc: "Recevez les vœux et félicitations de vos invités et répondez-leur directement sur WhatsApp.",
      },
      {
        title: "Accès à votre Espace Organisateur",
        desc: "Modifiez votre invitation, retrouvez votre lien officiel et suivez vos invités à tout moment.",
      },
      {
        title: "Partage illimité WhatsApp & Réseaux",
        desc: "Lien diffusable partout en 1 clic sans aucune restriction de nombre de convives.",
      },
    ] as FeatureItem[],
    carte: [
      {
        title: "Carte digitale haute couture épurée",
        desc: "Design graphique de prestige et photos haute définition (modèle visuel épuré, sans musique).",
      },
      {
        title: "Suivi des confirmations (RSVP) en direct",
        desc: "Collecte instantanée des présences, accompagnants et réponses de vos convives sur votre espace.",
      },
      {
        title: "Livre d'or digital & Réponses en 1 clic",
        desc: "Recevez les vœux et félicitations de vos invités et répondez-leur directement sur WhatsApp.",
      },
      {
        title: "Accès à votre Espace Organisateur",
        desc: "Modifiez votre invitation, retrouvez votre lien officiel et suivez vos invités à tout moment.",
      },
      {
        title: "Partage illimité WhatsApp & Réseaux",
        desc: "Lien diffusable partout en 1 clic sans aucune restriction de nombre de convives.",
      },
    ] as FeatureItem[],
  },
};

export default function PricingSection() {
  const [activeTab, setActiveTab] = useState<"events" | "express">("events");
  const [invitationType, setInvitationType] = useState<"carte" | "animee">("animee");

  return (
    <section id="tarifs" className="relative py-20 md:py-28 px-4 sm:px-6 lg:px-8 bg-[#fbf6ee] overflow-hidden">
      <div className="relative max-w-5xl mx-auto">
        {/* En-tête principal chic et épuré */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8f6f33] mb-3.5">
            Tarifs clairs &amp; sans surprise
          </p>
          <h2 className="font-serif not-italic text-3xl sm:text-4xl md:text-5xl text-[#1d120a] leading-tight mb-3">
            Une formule transparente pour chaque{" "}
            <span className="italic text-gold-foil font-normal">moment d&apos;exception</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#4f4134] mt-3 mb-7 leading-relaxed">
            Paiement unique, aucun abonnement caché. Votre lien officiel est disponible immédiatement après validation.
          </p>

          {/* Sélecteur de service */}
          <div className="bg-white border border-[#e4d8c4] p-1.5 rounded-2xl sm:rounded-full inline-flex flex-col sm:flex-row gap-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab("events")}
              className="px-5 sm:px-6 py-2.5 rounded-xl sm:rounded-full text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              style={
                activeTab === "events"
                  ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                  : { color: "#3d3126" }
              }
            >
              <span>🎉</span>
              <span>Invitations événementielles</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("express")}
              className="px-5 sm:px-6 py-2.5 rounded-xl sm:rounded-full text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
              style={
                activeTab === "express"
                  ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                  : { color: "#3d3126" }
              }
            >
              <span>🎁 Vœux, 💌 Mots doux &amp; ❤️ Espace Couple</span>
            </button>
          </div>
        </div>

        {/* ─────────────── ONGLET 1 : FORMULE PREMIUM UNIQUE ─────────────── */}
        {activeTab === "events" && (
          <div className="animate-in fade-in duration-300">
            {/* Toggle format animé vs carte statique */}
            <div className="text-center mb-8">
              <div className="bg-white border border-[#e4d8c4] p-1 rounded-full inline-flex shadow-xs">
                <button
                  type="button"
                  onClick={() => setInvitationType("animee")}
                  className="px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer"
                  style={
                    invitationType === "animee"
                      ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                      : { color: "#4f4134" }
                  }
                >
                  🎬 Invitation animée
                </button>
                <button
                  type="button"
                  onClick={() => setInvitationType("carte")}
                  className="px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer"
                  style={
                    invitationType === "carte"
                      ? { background: "linear-gradient(180deg, #3b2717, #150d07)", color: "#f0d999" }
                      : { color: "#4f4134" }
                  }
                >
                  📜 Invitation statique
                </button>
              </div>

              <p className="mt-3.5 max-w-md mx-auto text-xs text-[#4f4134] leading-relaxed">
                {invitationType === "carte"
                  ? "Format Carte Statique : modèle visuel épuré haute définition, sans musique ni son."
                  : "Format Animé Immersif : scénographie interactive avec musique d'ambiance et effets animés."}
              </p>
            </div>

            {/* Carte unique centrée : Formule Premium */}
            <div className="max-w-xl mx-auto">
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="card-lux p-7 sm:p-9 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
                    <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#1d120a]">
                      {PREMIUM_FORMULA.name}
                    </h3>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#1f150e] text-[#f5dfaa]">
                      Invitation + Suivi RSVP
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-[#5c4f42] mb-6 leading-relaxed">
                    {PREMIUM_FORMULA.tagline[invitationType]}
                  </p>

                  <div className="flex items-baseline gap-2 mb-7 pb-6 border-b border-[#e8dcc7]">
                    <span className="text-4xl sm:text-5xl font-serif font-bold text-[#1d120a] tracking-tight">
                      {PREMIUM_FORMULA.prices[invitationType]}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-[#7c6e5e]">
                      FCFA / événement · paiement unique
                    </span>
                  </div>

                  <ul className="space-y-4 mb-8">
                    {PREMIUM_FORMULA.features[invitationType].map((feature, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <CheckCircle2 size={17} className="text-[#b8924a] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-semibold text-[#1d120a] leading-snug">
                            {feature.title}
                          </p>
                          <p className="text-xs text-[#6b5e50] mt-0.5 leading-relaxed">
                            {feature.desc}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/create"
                  className="btn-lux w-full py-4 px-6 text-xs sm:text-[13px] group"
                >
                  <span>Choisir la Formule Premium ({PREMIUM_FORMULA.prices[invitationType]} F)</span>
                  <ArrowRight size={15} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
                </Link>
              </motion.div>
            </div>
          </div>
        )}

        {/* ─────────────── ONGLET 2 : VŒUX, MOTS DOUX & COUPLE ─────────────── */}
        {activeTab === "express" && (
          <div className="animate-in fade-in duration-300">
            <p className="text-center max-w-xl mx-auto mb-8 text-xs sm:text-sm text-[#5c4f42] leading-relaxed">
              Personnalisez vos textes, réglez en 1 clic et recevez immédiatement votre lien officiel à partager sur WhatsApp ou SMS.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {/* 1. LES MOTS DOUX : 1 000 FCFA */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="rounded-3xl bg-white p-6 shadow-[0_12px_35px_-16px_rgba(31,22,15,0.1)] transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="w-11 h-11 rounded-2xl bg-[#fff2f4] flex items-center justify-center text-2xl">
                      💌
                    </span>
                    <span className="text-[10px] uppercase font-semibold tracking-wider px-2.5 py-1 rounded-full bg-[#fff2f4] text-[#9e1b23]">
                      Mots doux
                    </span>
                  </div>

                  <h3 className="font-serif text-2xl font-bold text-[#1f160f] mb-1.5">
                    Mots doux
                  </h3>
                  <p className="text-xs text-[#6b5e50] mb-5 leading-relaxed">
                    Lettre d&apos;amour confidentielle, scellée avec une douce mélodie au piano.
                  </p>

                  <div className="flex items-baseline gap-1.5 mb-5 pb-4 border-b border-[#f4ece2]">
                    <span className="text-3xl font-serif font-bold text-[#9e1b23] tracking-tight">
                      1 000
                    </span>
                    <span className="text-xs font-medium text-gray-500">FCFA · unique</span>
                  </div>

                  <ul className="space-y-3 mb-6 text-xs text-[#4d3f35]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#d62828] shrink-0 mt-0.5" />
                      <span>Lettre d&apos;amour interactive confidentielle</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#d62828] shrink-0 mt-0.5" />
                      <span>Cachet de cire virtuel &amp; musique d&apos;ambiance</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#d62828] shrink-0 mt-0.5" />
                      <span>Message d&apos;accompagnement WhatsApp inclus</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#d62828] shrink-0 mt-0.5" />
                      <span>Lien officiel copiable en 1 clic</span>
                    </li>
                  </ul>
                </div>

                <Link
                  href="/create?category=Couple"
                  className="w-full py-3.5 rounded-full font-semibold text-xs tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer"
                  style={{ backgroundColor: "#9e1b23", color: "#ffffff" }}
                >
                  <span>Créer un Mot Doux (1 000 F)</span>
                  <ArrowRight size={14} />
                </Link>
              </motion.div>

              {/* 2. VŒUX & CÉLÉBRATIONS : 2 000 FCFA */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="card-lux p-6 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="w-11 h-11 rounded-2xl bg-[#f7efe2] flex items-center justify-center text-2xl">
                      🎁
                    </span>
                    <span className="text-[10px] uppercase font-semibold tracking-wider px-2.5 py-1 rounded-full bg-[#f7efe2] text-[#8f6f33]">
                      Célébrations
                    </span>
                  </div>

                  <h3 className="font-serif text-2xl font-bold text-[#1d120a] mb-1.5">
                    Vœux &amp; Célébrations
                  </h3>
                  <p className="text-xs text-[#4f4134] mb-5 leading-relaxed">
                    Carte interactive de vœux, d&apos;anniversaire et de moments inoubliables.
                  </p>

                  <div className="flex items-baseline gap-1.5 mb-5 pb-4 border-b border-[#e8dcc7]">
                    <span className="text-3xl font-serif font-bold text-[#1d120a] tracking-tight">
                      2 000
                    </span>
                    <span className="text-xs font-medium text-gray-500">FCFA · unique</span>
                  </div>

                  <ul className="space-y-3 mb-6 text-xs text-[#4a3d30]">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#b8924a] shrink-0 mt-0.5" />
                      <span>Carte interactive animée haute définition</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#b8924a] shrink-0 mt-0.5" />
                      <span>Musique d&apos;ambiance &amp; animation festive</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#b8924a] shrink-0 mt-0.5" />
                      <span>Message d&apos;accompagnement WhatsApp inclus</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#b8924a] shrink-0 mt-0.5" />
                      <span>Lien officiel direct &amp; partage instantané</span>
                    </li>
                  </ul>
                </div>

                <Link
                  href="/create?category=Vœux"
                  className="btn-lux w-full py-3.5 text-xs"
                >
                  <span>Créer des Vœux (2 000 F)</span>
                  <ArrowRight size={14} className="text-[#f0d999]" />
                </Link>
              </motion.div>

              {/* 3. ESPACE COUPLE : 4 000 FCFA */}
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="rounded-3xl p-6 text-white shadow-xl transition-all flex flex-col justify-between"
                style={{
                  background: "linear-gradient(180deg, #2a171b 0%, #140b0d 100%)",
                  border: "1px solid rgba(214, 40, 40, 0.45)",
                  color: "#ffffff",
                }}
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center text-2xl">
                      ❤️
                    </span>
                    <span
                      className="text-[10px] uppercase font-semibold tracking-wider px-2.5 py-1 rounded-full"
                      style={{ backgroundColor: "rgba(255,255,255,0.12)", color: "#fecdd3" }}
                    >
                      Espace Couple
                    </span>
                  </div>

                  <h3 className="font-serif text-2xl font-bold mb-1.5" style={{ color: "#fed7aa" }}>
                    Espace Couple
                  </h3>
                  <p className="text-xs mb-5 leading-relaxed" style={{ color: "rgba(255,255,255,0.78)" }}>
                    Carton d&apos;invitation secret haute couture pour surprendre votre partenaire.
                  </p>

                  <div className="flex items-baseline gap-1.5 mb-5 pb-4 border-b border-white/10">
                    <span className="text-3xl font-serif font-bold text-white tracking-tight">
                      4 000
                    </span>
                    <span className="text-xs font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>
                      FCFA · unique
                    </span>
                  </div>

                  <ul className="space-y-3 mb-6 text-xs" style={{ color: "rgba(255,255,255,0.86)" }}>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#f43f5e] shrink-0 mt-0.5" />
                      <span>Invitation romantique secrète en tête-à-tête</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#f43f5e] shrink-0 mt-0.5" />
                      <span>Date, heure, lieu secret &amp; dress-code</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#f43f5e] shrink-0 mt-0.5" />
                      <span>Bouton de confirmation complice &amp; musique</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 size={15} className="text-[#f43f5e] shrink-0 mt-0.5" />
                      <span>Message d&apos;accompagnement WhatsApp inclus</span>
                    </li>
                  </ul>
                </div>

                <Link
                  href="/create?category=Couple"
                  className="w-full py-3.5 rounded-full font-semibold text-xs tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
                  style={{ background: "linear-gradient(90deg, #e63946, #b91c1c)", color: "#ffffff" }}
                >
                  <span>Créer une Invitation Couple (4 000 F)</span>
                  <ArrowRight size={14} />
                </Link>
              </motion.div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
