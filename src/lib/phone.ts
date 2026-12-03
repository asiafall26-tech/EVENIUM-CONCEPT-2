/**
 * Numéros de téléphone : tous les pays, format international unique (E.164 : +221771234567).
 * Sert à l'import des contacts, aux réponses des invités et au rattachement d'une réponse à un invité.
 */
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

export const DEFAULT_COUNTRY: CountryCode = "SN";

/** Pays proposés en premier dans les listes */
const FREQUENT: CountryCode[] = ["SN", "FR", "CI", "ML", "GN", "MR", "GM", "MA", "BE", "CA", "US", "GB", "IT", "ES"];

export interface CountryOption {
  code: CountryCode;
  name: string;
  dial: string;
}

let cache: CountryOption[] | null = null;
/** Tous les pays (nom en français + indicatif), les fréquents d'abord */
export function countryOptions(): CountryOption[] {
  if (cache) return cache;
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames(["fr"], { type: "region" }); } catch { names = null; }
  const all = getCountries().map((code) => ({ code, name: names?.of(code) || code, dial: getCountryCallingCode(code) }));
  all.sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const top = FREQUENT.map((c) => all.find((x) => x.code === c)).filter(Boolean) as CountryOption[];
  cache = [...top, ...all.filter((x) => !FREQUENT.includes(x.code))];
  return cache;
}

export interface PhoneCheck {
  /** +221771234567, vide si invalide */
  e164: string;
  valid: boolean;
  country?: CountryCode;
  /** +221 77 123 45 67 */
  pretty: string;
}

/**
 * Lit un numéro saisi n'importe comment (« 77 123 45 67 », « +221 77… », « 00221… »).
 * Sans indicatif, le pays par défaut s'applique (règles du pays respectées : 0 initial, etc.).
 */
export function checkPhone(raw: string | null | undefined, country: CountryCode = DEFAULT_COUNTRY): PhoneCheck {
  let s = String(raw || "").trim();
  if (!s) return { e164: "", valid: false, pretty: "" };
  if (s.startsWith("00")) s = "+" + s.slice(2);
  const p = parsePhoneNumberFromString(s, s.startsWith("+") ? undefined : country);
  if (!p || !p.isValid()) return { e164: "", valid: false, pretty: s };
  return { e164: p.number, valid: true, country: p.country, pretty: p.formatInternational() };
}

/** Format international pour enregistrer / comparer (vide si invalide) */
export const toE164 = (raw: string | null | undefined, country: CountryCode = DEFAULT_COUNTRY) => checkPhone(raw, country).e164;

/** Deux numéros désignent-ils la même personne ? */
export function samePhone(a: string | null | undefined, b: string | null | undefined, country: CountryCode = DEFAULT_COUNTRY) {
  const x = toE164(a, country), y = toE164(b, country);
  return !!x && x === y;
}
