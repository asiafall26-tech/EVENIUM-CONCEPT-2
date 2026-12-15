"use client";

import { Check } from "lucide-react";
import { nearestColorName } from "@/components/invitations/sceau/palette";

/** Teintes proposées d'un toucher (code vestimentaire, thème) */
const PRESETS: { name: string; hex: string }[] = [
  { name: "Blanc", hex: "#ffffff" },
  { name: "Ivoire", hex: "#f1e7da" },
  { name: "Beige", hex: "#e8d5b0" },
  { name: "Champagne", hex: "#f1ddb8" },
  { name: "Doré", hex: "#c9a15a" },
  { name: "Rose poudré", hex: "#f3cfd6" },
  { name: "Vieux rose", hex: "#c08081" },
  { name: "Rouge", hex: "#d32f2f" },
  { name: "Bordeaux", hex: "#6d1a2a" },
  { name: "Lilas", hex: "#c8a2c8" },
  { name: "Bleu ciel", hex: "#a9d3ee" },
  { name: "Bleu roi", hex: "#1d3fbb" },
  { name: "Bleu marine", hex: "#1b2a4a" },
  { name: "Vert sauge", hex: "#9caf88" },
  { name: "Vert émeraude", hex: "#0f7b55" },
  { name: "Marron", hex: "#6b4226" },
  { name: "Gris", hex: "#8e8e8e" },
  { name: "Noir", hex: "#111111" },
];

const normalize = (v: string) => {
  let s = String(v || "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, "$&$&");
  return /^[0-9a-f]{6}$/i.test(s) ? `#${s.toLowerCase()}` : "";
};

/** Nom lisible d'une teinte : « #f3cfd6 » → « Rose poudré » */
export const colorLabel = (v: string) => {
  const hex = normalize(v);
  if (!hex) return "";
  return PRESETS.find((p) => p.hex === hex)?.name ?? nearestColorName(hex);
};

/**
 * Choix d'une couleur sans code : grande pastille (teinte sur mesure), nom en français,
 * et teintes proposées d'un toucher.
 */
export function ColorChoice({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label?: string }) {
  const hex = normalize(value) || "#c6a15b";
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-3">
        <label
          className="relative w-12 h-12 shrink-0 rounded-full cursor-pointer shadow-sm ring-1 ring-gray-300 ring-offset-2"
          style={{ background: hex }}
          title="Choisir une autre teinte"
        >
          <input
            type="color"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            value={hex}
            onChange={(e) => onChange(e.target.value)}
            aria-label={label ? `${label} : teinte sur mesure` : "Teinte sur mesure"}
          />
        </label>
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-gray-900 leading-tight">{colorLabel(hex)}</p>
          <p className="text-[12px] text-gray-500 leading-snug">Touchez une teinte ci-dessous, ou le rond pour une teinte sur mesure</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => {
          const on = p.hex === hex;
          return (
            <button
              key={p.hex}
              type="button"
              title={p.name}
              aria-label={p.name}
              aria-pressed={on}
              onClick={() => onChange(p.hex)}
              className={`relative w-8 h-8 rounded-full border transition-transform hover:scale-110 ${on ? "ring-2 ring-offset-2 ring-[#8f6f33] border-transparent" : "border-gray-300"}`}
              style={{ background: p.hex }}
            >
              {on && <Check size={14} className="absolute inset-0 m-auto" color={parseInt(p.hex.slice(1), 16) > 0x999999 ? "#3b2a12" : "#fff"} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
