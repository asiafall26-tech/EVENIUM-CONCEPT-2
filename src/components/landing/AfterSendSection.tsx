import { BookUser, CheckCircle2, MessageCircleHeart, Send } from "lucide-react";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";

const FEATURES = [
  { icon: BookUser, title: "Vos contacts", text: "Importés en un geste" },
  { icon: Send, title: "Envoi WhatsApp", text: "Un lien par invité" },
  { icon: CheckCircle2, title: "Réponses en direct", text: "Qui vient, qui ne vient pas" },
  { icon: MessageCircleHeart, title: "Votre merci", text: "Affiché à chaque réponse" },
];

export default function AfterSendSection() {
  return (
    <section style={{ backgroundColor: "#f8efe2", padding: "clamp(4rem, 7vw, 6rem) clamp(1.25rem, 4vw, 2.5rem)" }}>
      <div className="max-w-5xl mx-auto">
        <SectionHeading
          eyebrow="Après l'envoi"
          title={
            <>
              Vos invités, <span className="font-script text-gold-foil font-normal" style={{ fontSize: "1.3em" }}>simplement</span>
            </>
          }
        />
        <Reveal className="grid grid-cols-2 lg:grid-cols-4" style={{ gap: "clamp(1.5rem, 3vw, 2.5rem)" }}>
          {FEATURES.map((f) => (
            <div key={f.title} className="flex flex-col items-center text-center">
              <span
                className="flex items-center justify-center"
                style={{ width: "3.25rem", height: "3.25rem", borderRadius: "9999px", border: "1px solid rgba(184, 146, 74, 0.55)", color: "#8f6f33" }}
              >
                <f.icon size={20} strokeWidth={1.5} />
              </span>
              <h3 className="font-serif" style={{ marginTop: "0.9rem", fontSize: "1.3rem", color: "#1d120a" }}>
                {f.title}
              </h3>
              <p style={{ marginTop: "0.2rem", fontSize: "0.85rem", color: "#6b5434" }}>{f.text}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
