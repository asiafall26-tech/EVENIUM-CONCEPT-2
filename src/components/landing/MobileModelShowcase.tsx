"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, RotateCcw, Sparkles } from "lucide-react";

const MODEL_IFRAME_SRC =
  "/m/mariage-grace/index.html?demo=1&hideEdit=1&hideCta=1&autoShowcase=1";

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
      { rootMargin: "220px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [activated]);

  const handleReplay = () => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: "evenium:replay-showcase" },
        "*"
      );
    } catch {
      // Fallback: reload iframe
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
          "radial-gradient(ellipse 60% 50% at 72% 48%, rgba(212, 175, 55, 0.22), transparent 68%), radial-gradient(ellipse 55% 45% at 22% 20%, rgba(212, 175, 55, 0.10), transparent 70%), linear-gradient(180deg, #1d130b 0%, #140d07 52%, #191009 100%)",
        color: "#fbf3e4",
        padding: "clamp(4.25rem, 8vw, 6.75rem) clamp(1.25rem, 4vw, 2.5rem)",
      }}
    >
      <div
        className="relative max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-center"
        style={{ gap: "clamp(2.5rem, 5vw, 4rem)" }}
      >
        {/* Colonne éditoriale courte et chic */}
        <div className="lg:col-span-6 text-center lg:text-left flex flex-col items-center lg:items-start">
          <span
            className="inline-flex items-center gap-2 rounded-full font-semibold uppercase"
            style={{
              padding: "0.45rem 1.1rem",
              fontSize: "0.7rem",
              letterSpacing: "0.24em",
              color: "#f0d999",
              backgroundColor: "rgba(212, 175, 55, 0.12)",
              border: "1px solid rgba(212, 175, 55, 0.34)",
              marginBottom: "1.5rem",
            }}
          >
            <Sparkles size={13} style={{ color: "#e7c97f" }} />
            <span>Aperçu en direct</span>
          </span>

          <h2
            className="font-serif not-italic font-normal leading-[1.08] tracking-tight"
            style={{
              fontSize: "clamp(2.25rem, 5vw, 3.85rem)",
              color: "#fbf3e4",
              marginBottom: "1.25rem",
            }}
          >
            Une invitation{" "}
            <span className="italic text-gold-foil font-normal">vivante</span>
          </h2>

          <p
            className="leading-relaxed max-w-md"
            style={{
              fontSize: "clamp(0.98rem, 2vw, 1.12rem)",
              color: "rgba(243, 232, 214, 0.84)",
              marginBottom: "2rem",
            }}
          >
            Modèle <strong style={{ color: "#f5dfaa", fontWeight: 600 }}>Grâce &amp; Emmanuel · Lin &amp; Or</strong> — ouverture animée, pétales dorés et suivi RSVP.
          </p>

          <div
            className="flex flex-col sm:flex-row items-center justify-center lg:justify-start w-full sm:w-auto"
            style={{ gap: "0.9rem" }}
          >
            <Link
              href="/create?model=custom%3Amariage-grace"
              className="btn-gold-foil inline-flex items-center justify-center gap-2.5 rounded-full font-bold uppercase w-full sm:w-auto group"
              style={{
                padding: "1rem 2rem",
                fontSize: "0.78rem",
                letterSpacing: "0.14em",
                background:
                  "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 48%, #d4af57 100%)",
                color: "#170f09",
                boxShadow:
                  "0 14px 32px -10px rgba(212, 175, 55, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.55)",
              }}
            >
              <span>Utiliser ce modèle</span>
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
                padding: "0.95rem 1.65rem",
                fontSize: "0.74rem",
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

        {/* Colonne Mobile ultra-esthétique */}
        <div className="lg:col-span-6 flex justify-center">
          <div
            className="relative"
            style={{
              width: "min(334px, 86vw)",
            }}
          >
            {/* Halo doré subtil derrière le téléphone */}
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: "-18px",
                borderRadius: "4rem",
                background:
                  "radial-gradient(circle at 50% 45%, rgba(212, 175, 55, 0.28), transparent 70%)",
                filter: "blur(24px)",
                pointerEvents: "none",
              }}
            />

            {/* Boutons physiques latéraux */}
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "-3px",
                top: "108px",
                width: "3px",
                height: "34px",
                borderRadius: "3px 0 0 3px",
                background: "linear-gradient(180deg, #e7c97f, #8f6f33)",
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "-3px",
                top: "156px",
                width: "3px",
                height: "54px",
                borderRadius: "3px 0 0 3px",
                background: "linear-gradient(180deg, #e7c97f, #8f6f33)",
              }}
            />
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                right: "-3px",
                top: "136px",
                width: "3px",
                height: "68px",
                borderRadius: "0 3px 3px 0",
                background: "linear-gradient(180deg, #e7c97f, #8f6f33)",
              }}
            />

            {/* Châssis titane & or champagne */}
            <div
              style={{
                position: "relative",
                borderRadius: "3.15rem",
                padding: "3px",
                background:
                  "linear-gradient(145deg, #ecd396 0%, #8f6f33 26%, #2c1e12 52%, #c9a45e 82%, #5c431f 100%)",
                boxShadow:
                  "0 36px 80px -20px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 240, 200, 0.14)",
              }}
            >
              {/* Bordure intérieure obsidienne */}
              <div
                style={{
                  position: "relative",
                  borderRadius: "3rem",
                  backgroundColor: "#0c0907",
                  padding: "10px",
                }}
              >
                {/* Écran */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: "clamp(585px, 74vh, 665px)",
                    borderRadius: "2.35rem",
                    overflow: "hidden",
                    backgroundColor: "#f3ece1",
                  }}
                >
                  {/* Dynamic Island */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      top: "10px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      width: "92px",
                      height: "24px",
                      borderRadius: "9999px",
                      backgroundColor: "#0b0907",
                      zIndex: 20,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      paddingRight: "8px",
                      boxShadow: "0 2px 10px rgba(0,0,0,0.35)",
                      pointerEvents: "none",
                    }}
                  >
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "9999px",
                        background:
                          "radial-gradient(circle at 35% 35%, #3d5a80, #0c121c 70%)",
                        border: "1px solid rgba(255,255,255,0.12)",
                      }}
                    />
                  </div>

                  {/* Invitation interactive en défilement automatique */}
                  {activated ? (
                    <iframe
                      ref={iframeRef}
                      src={MODEL_IFRAME_SRC}
                      title="Aperçu animé — Mariage Grâce & Emmanuel"
                      allow="autoplay"
                      style={{
                        width: "100%",
                        height: "100%",
                        border: "0",
                        display: "block",
                        backgroundColor: "#f3ece1",
                      }}
                    />
                  ) : (
                    <img
                      src="/invitations/mariage-grace/ouverture.jpg"
                      alt="Mariage Grâce & Emmanuel — Lin & Or"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  )}

                  {/* Indicateur bas iPhone */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      bottom: "7px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      width: "110px",
                      height: "4px",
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
