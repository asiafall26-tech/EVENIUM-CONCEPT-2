import Link from "next/link";
import { ArrowRight, BookUser, CheckCircle2, MessageCircleHeart, Send } from "lucide-react";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";

const FEATURES = [
  {
    icon: BookUser,
    title: "Vos contacts en un geste",
    text: "Importez le répertoire de votre téléphone, cochez vos invités : c'est prêt.",
  },
  {
    icon: Send,
    title: "Envoi WhatsApp & SMS",
    text: "Chaque invité reçoit son lien personnel, avec votre message.",
  },
  {
    icon: CheckCircle2,
    title: "Qui vient, qui ne vient pas",
    text: "Les réponses arrivent en direct : confirmé, décliné, en attente.",
  },
  {
    icon: MessageCircleHeart,
    title: "Votre mot de remerciement",
    text: "Dès qu'un invité répond, il lit le message que vous avez écrit pour lui.",
  },
];

/* Aperçu du suivi des réponses tel qu'il apparaît dans le dashboard */
const GUESTS = [
  { name: "Awa Diop", phone: "+221 77 123 45 67", status: "Confirmé", tone: "ok" },
  { name: "Moussa Ndiaye", phone: "+33 6 12 34 56 78", status: "Décliné", tone: "no" },
  { name: "Koffi Yao", phone: "+225 07 01 02 03 04", status: "En attente", tone: "wait" },
] as const;

const TONES = {
  ok: { bg: "rgba(16, 185, 129, 0.12)", fg: "#047857" },
  no: { bg: "rgba(225, 29, 72, 0.1)", fg: "#be123c" },
  wait: { bg: "rgba(212, 175, 55, 0.16)", fg: "#8f6f33" },
};

export default function AfterSendSection() {
  return (
    <section
      className="bg-silk relative overflow-hidden"
      style={{
        backgroundColor: "#f8efe2",
        padding: "clamp(4.5rem, 8vw, 7rem) clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      <div className="relative max-w-7xl mx-auto">
        <SectionHeading
          eyebrow="Après l'envoi"
          title={
            <>
              Vos invités, <span className="italic text-gold-foil font-normal">sous contrôle</span>
            </>
          }
        />

        <Reveal className="grid grid-cols-1 lg:grid-cols-2 items-center" style={{ gap: "clamp(2rem, 5vw, 4rem)" }}>
          {/* Fonctions */}
          <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: "clamp(1rem, 2vw, 1.4rem)" }}>
            {FEATURES.map((f) => (
              <article
                key={f.title}
                className="card-lux flex items-start gap-4 sm:block"
                style={{ padding: "clamp(1.1rem, 2.6vw, 1.85rem)", borderRadius: "1.5rem" }}
              >
                <span
                  className="flex items-center justify-center shrink-0"
                  style={{
                    width: "2.75rem",
                    height: "2.75rem",
                    borderRadius: "0.9rem",
                    background: "linear-gradient(180deg, #3b2717 0%, #150d07 100%)",
                    color: "#f0d999",
                  }}
                >
                  <f.icon size={19} strokeWidth={1.6} />
                </span>
                <div className="min-w-0">
                  <h3 className="font-serif leading-snug sm:mt-[1.1rem]" style={{ fontSize: "clamp(1.12rem, 2.4vw, 1.3rem)", color: "#1d120a" }}>
                    {f.title}
                  </h3>
                  <p className="leading-relaxed" style={{ marginTop: "0.35rem", fontSize: "0.92rem", color: "#4a3d30" }}>
                    {f.text}
                  </p>
                </div>
              </article>
            ))}
          </div>

          {/* Aperçu du tableau de bord */}
          <div
            className="relative shadow-2xl"
            style={{
              borderRadius: "1.75rem",
              padding: "clamp(1.4rem, 3vw, 2rem)",
              backgroundColor: "#150d07",
              backgroundImage:
                "radial-gradient(ellipse 70% 55% at 50% 0%, rgba(212, 175, 55, 0.18), transparent 70%), linear-gradient(160deg, #24170d 0%, #150d07 65%)",
              border: "1px solid rgba(201, 164, 94, 0.35)",
              color: "#fbf3e4",
            }}
          >
            <p style={{ fontSize: "0.7rem", fontWeight: 600, letterSpacing: "0.24em", textTransform: "uppercase", color: "#d9bd7c" }}>
              Votre dashboard
            </p>
            <div className="grid grid-cols-3" style={{ gap: "0.7rem", marginTop: "1rem" }}>
              {[
                { n: "84", l: "Confirmés" },
                { n: "12", l: "Déclinés" },
                { n: "24", l: "En attente" },
              ].map((s) => (
                <div
                  key={s.l}
                  className="text-center"
                  style={{ borderRadius: "1rem", padding: "0.85rem 0.4rem", background: "rgba(255, 248, 235, 0.06)", border: "1px solid rgba(212, 175, 55, 0.22)" }}
                >
                  <p className="font-serif text-gold-foil" style={{ fontSize: "clamp(1.6rem, 4vw, 2.1rem)", lineHeight: 1 }}>{s.n}</p>
                  <p style={{ marginTop: "0.35rem", fontSize: "0.72rem", color: "rgba(243, 232, 214, 0.8)" }}>{s.l}</p>
                </div>
              ))}
            </div>

            <ul style={{ marginTop: "1.1rem", borderRadius: "1.1rem", overflow: "hidden", background: "#fbf6ee" }}>
              {GUESTS.map((g, i) => (
                <li
                  key={g.name}
                  className="flex items-center justify-between"
                  style={{ gap: "0.75rem", padding: "0.85rem 1rem", borderTop: i ? "1px solid #efe4d2" : "none" }}
                >
                  <div className="min-w-0">
                    <p style={{ fontSize: "0.92rem", fontWeight: 600, color: "#1d120a" }}>{g.name}</p>
                    <p style={{ fontSize: "0.75rem", color: "#7a6a55" }}>{g.phone}</p>
                  </div>
                  <span
                    className="shrink-0"
                    style={{ fontSize: "0.72rem", fontWeight: 700, padding: "0.3rem 0.7rem", borderRadius: "9999px", background: TONES[g.tone].bg, color: TONES[g.tone].fg }}
                  >
                    {g.status}
                  </span>
                </li>
              ))}
            </ul>

            <div
              style={{ marginTop: "1rem", borderRadius: "1.1rem", padding: "0.9rem 1rem", background: "rgba(255, 248, 235, 0.07)", border: "1px dashed rgba(212, 175, 55, 0.4)" }}
            >
              <p style={{ fontSize: "0.7rem", fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "#d9bd7c" }}>
                Vu par Awa après sa réponse
              </p>
              <p className="font-serif italic" style={{ marginTop: "0.4rem", fontSize: "1.05rem", color: "#fbf3e4" }}>
                « Merci pour votre réponse Awa ! Nous avons hâte de vous retrouver. »
              </p>
            </div>
          </div>
        </Reveal>

        <div className="text-center" style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)" }}>
          <Link href="/create" className="btn-lux group" style={{ padding: "1.18rem 2.6rem", fontSize: "0.82rem" }}>
            <span>Créer mon invitation</span>
            <ArrowRight size={17} strokeWidth={1.75} className="text-[#f0d999] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}
