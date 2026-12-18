"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, RotateCcw } from "lucide-react";

const MODEL_IFRAME_SRC =
  "/m/mariage-dieynaba-lamine-palace/index.html?demo=1&hideEdit=1&hideCta=1&autoShowcase=1";

const HIGHLIGHTS = [
  "Vidéo d'ouverture & musique d'ambiance",
  "Programme, lieux & itinéraires intégrés",
  "Confirmation de présence (RSVP) en un clic",
];

export default function MobileModelShowcase() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || activated) return;
    if (typeof IntersectionObserver === "undefined") {
      setActivated(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setActivated(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [activated]);

  // Son de la vitrine : le navigateur n'autorise la musique qu'après un geste du visiteur.
  // Au premier clic / toucher / touche n'importe où sur la page, on lance la musique de l'invitation
  // DANS ce même geste (iframe de même origine → appel direct, accepté aussi par Safari iOS).
  useEffect(() => {
    if (!activated) return;
    const events = ["pointerdown", "touchend", "keydown"] as const;
    const kick = () => {
      try {
        const w = iframeRef.current?.contentWindow as (Window & { __evShowcaseSound?: () => void }) | null | undefined;
        w?.__evShowcaseSound?.();
      } catch {
        /* iframe pas encore prête */
      }
    };
    events.forEach((t) => document.addEventListener(t, kick, { capture: true, passive: true }));
    return () => events.forEach((t) => document.removeEventListener(t, kick, { capture: true }));
  }, [activated]);

  const handleReplay = () => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: "evenium:replay-showcase" },
        "*"
      );
    } catch {
      if (iframeRef.current) {
        iframeRef.current.src = `${MODEL_IFRAME_SRC}&t=${Date.now()}`;
      }
    }
  };

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden"
      style={{
        backgroundColor: "#140d07",
        backgroundImage:
          "radial-gradient(ellipse 60% 50% at 72% 48%, rgba(212, 175, 55, 0.2), transparent 68%), radial-gradient(ellipse 55% 45% at 22% 20%, rgba(212, 175, 55, 0.08), transparent 70%), linear-gradient(180deg, #1d130b 0%, #140d07 52%, #191009 100%)",
        color: "#fbf3e4",
        padding: "clamp(4rem, 7vw, 6.5rem) clamp(1rem, 3.5vw, 2.5rem)",
      }}
    >
      <div
        className="relative max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-center"
        style={{ gap: "clamp(2.5rem, 5vw, 4rem)" }}
      >
        {/* Colonne éditoriale claire et concrète */}
        <div className="lg:col-span-5 text-center lg:text-left flex flex-col items-center lg:items-start">
          <p
            className="font-semibold uppercase"
            style={{
              fontSize: "0.7rem",
              letterSpacing: "0.26em",
              color: "#e7c97f",
              marginBottom: "1rem",
            }}
          >
            Exemple réel · Mariage
          </p>

          <h2
            className="font-serif not-italic font-normal leading-[1.08] tracking-tight"
            style={{
              fontSize: "clamp(2.15rem, 4.8vw, 3.5rem)",
              color: "#fbf3e4",
              marginBottom: "1.15rem",
            }}
          >
            L&apos;émotion dès{" "}
            <span className="italic text-gold-foil font-normal">l&apos;ouverture</span>
          </h2>

          <p
            className="leading-relaxed max-w-md"
            style={{
              fontSize: "clamp(0.95rem, 1.8vw, 1.06rem)",
              color: "rgba(243, 232, 214, 0.84)",
              marginBottom: "1.65rem",
            }}
          >
            Envoyée en un lien WhatsApp, votre invitation s&apos;ouvre sur le téléphone de chaque invité comme un faire-part sur mesure.
          </p>

          {/* 3 bénéfices concrets */}
          <ul
            className="text-left"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.65rem",
              marginBottom: "2rem",
            }}
          >
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-center"
                style={{ gap: "0.65rem", fontSize: "0.92rem", color: "#f5e9d4" }}
              >
                <span
                  className="shrink-0 flex items-center justify-center rounded-full"
                  style={{
                    width: "1.25rem",
                    height: "1.25rem",
                    backgroundColor: "rgba(212, 175, 55, 0.16)",
                    border: "1px solid rgba(212, 175, 55, 0.45)",
                    color: "#f0d999",
                  }}
                >
                  <Check size={11} strokeWidth={2.5} />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div
            className="flex flex-col sm:flex-row items-center justify-center lg:justify-start w-full sm:w-auto"
            style={{ gap: "0.85rem" }}
          >
            <Link
              href="/create?model=custom%3Amariage-dieynaba-lamine-palace"
              className="btn-gold-foil inline-flex items-center justify-center gap-2.5 rounded-full font-bold uppercase w-full sm:w-auto group"
              style={{
                padding: "1rem 1.9rem",
                fontSize: "0.76rem",
                letterSpacing: "0.14em",
                background:
                  "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 48%, #d4af57 100%)",
                color: "#170f09",
                boxShadow:
                  "0 14px 32px -10px rgba(212, 175, 55, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.55)",
              }}
            >
              <span>Personnaliser ce modèle</span>
              <ArrowRight
                size={16}
                strokeWidth={2}
                className="transition-transform group-hover:translate-x-1"
              />
            </Link>

            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center justify-center gap-2 rounded-full font-semibold uppercase cursor-pointer transition-all w-full sm:w-auto"
              style={{
                padding: "0.95rem 1.45rem",
                fontSize: "0.72rem",
                letterSpacing: "0.14em",
                color: "#f0d999",
                backgroundColor: "rgba(255, 248, 235, 0.06)",
                border: "1px solid rgba(212, 175, 55, 0.36)",
              }}
            >
              <RotateCcw size={14} />
              <span>Rejouer</span>
            </button>
          </div>
        </div>

        {/* Colonne Mobile grand format, lisible et bord à bord */}
        <div className="lg:col-span-7 flex justify-center">
          <div
            className="relative"
            style={{
              width: "min(396px, 94vw)",
            }}
          >
            {/* Halo doré doux */}
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: "-16px",
                borderRadius: "3.5rem",
                background:
                  "radial-gradient(circle at 50% 45%, rgba(212, 175, 55, 0.24), transparent 70%)",
                filter: "blur(24px)",
                pointerEvents: "none",
              }}
            />

            {/* Boutons physiques fins */}
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "-2.5px",
                top: "120px",
                width: "2.5px",
                height: "36px",
                borderRadius: "3px 0 0 3px",
                background: "linear-gradient(180deg, #e7c97f, #8f6f33)",
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "-2.5px",
                top: "170px",
                width: "2.5px",
                height: "56px",
                borderRadius: "3px 0 0 3px",
                background: "linear-gradient(180deg, #e7c97f, #8f6f33)",
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                right: "-2.5px",
                top: "148px",
                width: "2.5px",
                height: "70px",
                borderRadius: "0 3px 3px 0",
                background: "linear-gradient(180deg, #e7c97f, #8f6f33)",
              }}
            />

            {/* Châssis fin titane & or champagne */}
            <div
              style={{
                position: "relative",
                borderRadius: "2.9rem",
                padding: "2.5px",
                background:
                  "linear-gradient(145deg, #ecd396 0%, #8f6f33 26%, #2c1e12 52%, #c9a45e 82%, #5c431f 100%)",
                boxShadow:
                  "0 36px 80px -20px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 240, 200, 0.14)",
              }}
            >
              {/* Bordure intérieure ultra-fine */}
              <div
                style={{
                  position: "relative",
                  borderRadius: "2.75rem",
                  backgroundColor: "#0c0907",
                  padding: "6px",
                }}
              >
                {/* Écran large, grand format portrait */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: "clamp(650px, 82vh, 760px)",
                    borderRadius: "2.35rem",
                    overflow: "hidden",
                    backgroundColor: "#fffdf8",
                  }}
                >
                  {/* Dynamic Island discret */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      top: "8px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      width: "70px",
                      height: "18px",
                      borderRadius: "9999px",
                      backgroundColor: "#0b0907",
                      zIndex: 20,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      paddingRight: "6px",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
                      pointerEvents: "none",
                    }}
                  >
                    <span
                      style={{
                        width: "6px",
                        height: "6px",
                        borderRadius: "9999px",
                        background:
                          "radial-gradient(circle at 35% 35%, #3d5a80, #0c121c 70%)",
                      }}
                    />
                  </div>

                  {/* Invitation interactive */}
                  {activated ? (
                    <iframe
                      ref={iframeRef}
                      src={MODEL_IFRAME_SRC}
                      title="Démonstration — Mariage Grand Hôtel"
                      allow="autoplay"
                      style={{
                        width: "100%",
                        height: "100%",
                        border: "0",
                        display: "block",
                        backgroundColor: "#2a1018",
                      }}
                    />
                  ) : (
                    <img
                      src="/invitations/mariage-dieynaba-lamine-palace/portes0.jpg"
                      alt="Mariage Grand Hôtel"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  )}

                  {/* Indicateur bas discret */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      bottom: "6px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      width: "100px",
                      height: "3.5px",
                      borderRadius: "9999px",
                      backgroundColor: "rgba(255, 255, 255, 0.55)",
                      zIndex: 20,
                      pointerEvents: "none",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
