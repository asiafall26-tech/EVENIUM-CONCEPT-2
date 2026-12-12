/**
 * Configuration du paiement direct Wave / Orange Money (numéros marchands/personnels de l'admin).
 * Stockée dans la table existante `invitation_model_defaults` sous une clé réservée (aucune migration SQL requise),
 * avec repli sur les variables d'environnement si renseignées.
 */
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { MODEL_DEFAULTS_TABLE } from "@/lib/modelDefaults";

const SETTINGS_KEY = "__evenium_direct_payment_settings__";

export interface DirectPaymentSettings {
  /** Active le paiement direct sur vos numéros Wave / Orange Money */
  enabled: boolean;
  /** Nom affiché au client (ex. « Evenium ») */
  holderName: string;
  /** Numéro Wave (ex. « +221 77 123 45 67 ») */
  waveNumber: string;
  /** Lien Wave Business facultatif (ex. https://pay.wave.com/m/...) */
  waveLink: string;
  /** Numéro Orange Money (ex. « +221 77 123 45 67 ») */
  omNumber: string;
  /** Numéro WhatsApp d'assistance facultatif */
  whatsappNumber: string;
  /** Délai estimé affiché au client pendant la vérification (en minutes, ex. 5) */
  waitMinutes: number;
  /** Consigne facultative affichée sur la page de paiement */
  instructions: string;
}

export const DEFAULT_DIRECT_SETTINGS: DirectPaymentSettings = {
  enabled: true,
  holderName: process.env.DIRECT_HOLDER_NAME || "Evenium",
  waveNumber: process.env.DIRECT_WAVE_NUMBER || "",
  waveLink: process.env.DIRECT_WAVE_LINK || "",
  omNumber: process.env.DIRECT_OM_NUMBER || "",
  whatsappNumber: process.env.DIRECT_WHATSAPP_NUMBER || "",
  waitMinutes: 5,
  instructions: "",
};

const cleanText = (v: unknown, max = 140) => String(v ?? "").trim().slice(0, max);

const cleanUrl = (v: unknown) => {
  const s = String(v ?? "").trim().slice(0, 300);
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : "";
};

export function normalizeDirectSettings(raw?: Partial<DirectPaymentSettings> | null): DirectPaymentSettings {
  const merged = { ...DEFAULT_DIRECT_SETTINGS, ...(raw || {}) };
  const rawWait = Number(merged.waitMinutes);
  const waitMinutes = Number.isFinite(rawWait) && rawWait >= 1 ? Math.min(180, Math.round(rawWait)) : 5;
  return {
    enabled: merged.enabled !== false,
    holderName: cleanText(merged.holderName, 80) || "Evenium",
    waveNumber: cleanText(merged.waveNumber, 32),
    waveLink: cleanUrl(merged.waveLink),
    omNumber: cleanText(merged.omNumber, 32),
    whatsappNumber: cleanText(merged.whatsappNumber, 32),
    waitMinutes,
    instructions: cleanText(merged.instructions, 280),
  };
}

/** Retourne vrai si le paiement direct est activé et qu'au moins un moyen (Wave ou OM) est configuré. */
export function isDirectPaymentReady(cfg: DirectPaymentSettings): boolean {
  return Boolean(cfg.enabled && (cfg.waveNumber || cfg.omNumber || cfg.waveLink));
}

/** Lit la configuration depuis Supabase (serveur uniquement). */
export async function getDirectPaymentSettings(): Promise<DirectPaymentSettings> {
  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from(MODEL_DEFAULTS_TABLE)
      .select("content")
      .eq("model_id", SETTINGS_KEY)
      .maybeSingle();
    if (error || !data?.content || typeof data.content !== "object") {
      return normalizeDirectSettings(null);
    }
    return normalizeDirectSettings(data.content as Partial<DirectPaymentSettings>);
  } catch {
    return normalizeDirectSettings(null);
  }
}

/** Sauvegarde la configuration dans Supabase (serveur uniquement, réservé admin). */
export async function saveDirectPaymentSettings(next: Partial<DirectPaymentSettings>): Promise<DirectPaymentSettings> {
  const clean = normalizeDirectSettings(next);
  const admin = getSupabaseAdmin();
  const { error } = await admin
    .from(MODEL_DEFAULTS_TABLE)
    .upsert(
      {
        model_id: SETTINGS_KEY,
        content: clean,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "model_id" },
    );
  if (error) throw error;
  return clean;
}

/** Génère un code de référence court facile à communiquer sur Wave / Orange Money / WhatsApp (ex. EV-4A9C). */
export function makeReferenceCode(paymentId: string): string {
  const hex = paymentId.replace(/[^a-f0-9]/gi, "").slice(0, 6).toUpperCase();
  return `EV-${hex || "0000"}`;
}
