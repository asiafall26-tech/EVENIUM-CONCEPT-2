"use client";

/**
 * Heure choisie dans deux listes déroulantes (heures, minutes par 5) au lieu d'une saisie à la main.
 * Valeur au format « HH:MM », comme un champ <input type="time"> ; vide tant qu'aucune heure n'est choisie.
 */
const pad = (n: number | string) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));
const STEP_MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));

export function TimeSelect({
  value,
  onChange,
  onFocus,
  className = "",
  selectClassName = "",
  allowEmpty = false,
}: {
  /** L'heure peut être retirée (option « Sans heure ») */
  allowEmpty?: boolean;
  value: string | undefined | null;
  onChange: (v: string) => void;
  onFocus?: () => void;
  className?: string;
  selectClassName?: string;
}) {
  const m = String(value ?? "").match(/^(\d{1,2})\s*[:hH.]\s*(\d{1,2})?/);
  const hh = m ? pad(Math.min(23, Number(m[1]))) : "";
  const mm = m ? pad(Math.min(59, Number(m[2] ?? 0))) : "";
  // Une heure déjà enregistrée hors pas de 5 minutes (ex. 18:07) reste proposée telle quelle
  const minutes = mm && !STEP_MINUTES.includes(mm) ? [...STEP_MINUTES, mm].sort() : STEP_MINUTES;
  const sel =
    `min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-2 py-2.5 text-center text-base font-semibold text-gray-900 outline-none focus:border-[#b8924a] focus:ring-2 focus:ring-[#b8924a]/30 cursor-pointer ${selectClassName}`;

  return (
    <div className={`flex items-center gap-1.5 ${className}`} onFocus={onFocus}>
      <select
        aria-label="Heure"
        className={sel}
        value={hh}
        onChange={(e) => onChange(e.target.value ? `${e.target.value}:${mm || "00"}` : "")}
      >
        {(!hh || allowEmpty) && <option value="">{allowEmpty ? "Sans heure" : "--"}</option>}
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className="font-bold text-gray-600">h</span>
      <select
        aria-label="Minutes"
        className={sel}
        value={mm || "00"}
        onChange={(e) => onChange(`${hh || "12"}:${e.target.value}`)}
      >
        {minutes.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
    </div>
  );
}
