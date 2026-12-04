import { BookUser, CheckCircle2, MessageCircleHeart, Send } from "lucide-react";
import Reveal from "@/components/landing/Reveal";
import SectionHeading from "@/components/landing/SectionHeading";

const FEATURES = [
  { icon: BookUser, title: "Invitez depuis votre répertoire", text: "Cochez vos proches, ils sont ajoutés." },
  { icon: Send, title: "Une invitation à son nom", text: "Chacun reçoit la sienne sur WhatsApp." },
  { icon: CheckCircle2, title: "Comptez vos invités", text: "Qui vient, qui ne vient pas, en direct." },
  { icon: MessageCircleHeart, title: "Remerciez chaque réponse", text: "Vos mots s'affichent dès qu'ils répondent." },
];

export default function AfterSendSection() {
  return (
    <section style={{ backgroundColor: "#f8efe2", padding: "clamp(4rem, 7vw, 6rem) clamp(1.25rem, 4vw, 2.5rem)" }}>
      <div className="max-w-5xl mx-auto">
        <SectionHeading
          eyebrow="Après l'envoi"
          title={
            <>
              Chaque réponse, <span className="font-script text-gold-foil font-normal" style={{ fontSize: "1.3em" }}>sous vos yeux</span>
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
              <h3 className="font-serif" style={{ marginTop: "0.9rem", fontSize: "clamp(1.15rem, 2.4vw, 1.3rem)", lineHeight: 1.2, color: "#1d120a" }}>
                {f.title}
              </h3>
              <p style={{ marginTop: "0.35rem", fontSize: "0.88rem", lineHeight: 1.45, color: "#5a4632", maxWidth: "15rem" }}>{f.text}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
