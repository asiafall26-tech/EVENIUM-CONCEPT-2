import { BookUser, CheckCircle2, MessageCircleHeart, Send } from "lucide-react";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";

const FEATURES = [
  {
    icon: BookUser,
    title: "Centralisez vos invités",
    text: "Importez vos proches depuis votre répertoire et organisez votre liste en un instant.",
  },
  {
    icon: Send,
    title: "Partagez en un clic",
    text: "Envoyez chaque invitation par WhatsApp ou SMS avec un message d'accompagnement prêt à l'emploi.",
  },
  {
    icon: CheckCircle2,
    title: "Suivez les présences en direct",
    text: "Consultez immédiatement qui confirme, qui décline et le nombre exact de personnes attendues.",
  },
  {
    icon: MessageCircleHeart,
    title: "Répondez aux mots reçus",
    text: "Retrouvez tous les vœux laissés par vos invités et remerciez-les directement depuis votre espace.",
  },
];

export default function AfterSendSection() {
  return (
    <section style={{ backgroundColor: "#f8efe2", padding: "clamp(4rem, 7vw, 6rem) clamp(1.25rem, 4vw, 2.5rem)" }}>
      <div className="max-w-5xl mx-auto">
        <SectionHeading
          eyebrow="Après l'envoi"
          title={
            <>
              Gardez la maîtrise, <span className="font-script text-gold-foil font-normal" style={{ fontSize: "1.3em" }}>en toute sérénité</span>
            </>
          }
          lead="Votre tableau de bord rassemble en temps réel chaque confirmation et chaque attention de vos proches."
        />
        <Reveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" style={{ gap: "clamp(1.25rem, 2.5vw, 1.75rem)" }}>
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="flex flex-col items-center text-center bg-white/80"
              style={{
                padding: "1.5rem 1.25rem",
                borderRadius: "1.4rem",
                border: "1px solid #eadfcb",
              }}
            >
              <span
                className="flex items-center justify-center"
                style={{ width: "3.15rem", height: "3.15rem", borderRadius: "9999px", border: "1px solid rgba(184, 146, 74, 0.55)", backgroundColor: "#fbf7ef", color: "#8f6f33" }}
              >
                <f.icon size={20} strokeWidth={1.5} />
              </span>
              <h3 className="font-serif" style={{ marginTop: "0.95rem", fontSize: "clamp(1.12rem, 2.2vw, 1.28rem)", lineHeight: 1.2, color: "#1d120a" }}>
                {f.title}
              </h3>
              <p style={{ marginTop: "0.45rem", fontSize: "0.86rem", lineHeight: 1.5, color: "#5a4632", maxWidth: "16rem" }}>{f.text}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
