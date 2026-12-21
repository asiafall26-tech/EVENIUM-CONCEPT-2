/**
 * Tarification individuelle par modèle d'invitation (gérée depuis le dashboard Admin).
 * Stockée dans la table existante `invitation_model_defaults` sous la ligne réservée `__model_pricing__`
 * (`content: { prices: { [modelId]: number } }`) — aucune migration SQL requise et synchronisation temps réel native.
 * Si un modèle n'a pas de tarif personnalisé, il utilise automatiquement le barème de son format (`modelPriceFcfa`).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { MODEL_DEFAULTS_TABLE, type InvitationKind } from "@/lib/modelDefaults";
import { isCustomModelId, slugOfModelId } from "@/lib/customModels";
import { modelPriceFcfa } from "@/lib/payments/pricing";
import { registerInvalidator } from "@/lib/syncService";

export const MODEL_PRICING_ROW_ID = "__model_pricing__";
export const MIN_MODEL_PRICE_FCFA = 100;
export const MAX_MODEL_PRICE_FCFA = 10_000_000;

/** Dictionnaire des tarifs personnalisés par modèle (clé canonique -> montant entier en FCFA). */
export type ModelPriceMap = Record<string, number>;

/** Normalise l'identifiant d'un modèle en clé canonique (`invit-7`, `custom:<slug>`). */
export function normalizeModelPriceKey(modelId: string): string {
  const clean = String(modelId || "").trim();
  if (!clean) return "";
  if (clean.startsWith("custom:")) {
    return `custom:${clean.slice("custom:".length).trim()}`;
  }
  if (/^invit-\d+$/i.test(clean)) {
    return clean.toLowerCase();
  }
  if (isCustomModelId(clean)) {
    return `custom:${slugOfModelId(clean)}`;
  }
  // Tout autre identifiant de type slug (ex. "loy", "mariage-awa-mustapha") -> custom:<slug>
  if (/^[a-z0-9-]+$/i.test(clean) && !clean.startsWith("invit-")) {
    return `custom:${clean}`;
  }
  return clean;
}

/** Valide et arrondit un montant FCFA (retourne null si vide/invalide). */
export function sanitizePriceFcfa(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = typeof raw === "number" ? raw : Number(String(raw).replace(/\s+/g, ""));
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < MIN_MODEL_PRICE_FCFA || rounded > MAX_MODEL_PRICE_FCFA) return null;
  return rounded;
}

/** Extrait une map propre de prix personnalisés depuis la colonne JSONB `content`. */
export function parseModelPriceMap(raw: unknown): ModelPriceMap {
  if (!raw || typeof raw !== "object") return {};
  const source = (raw as { prices?: unknown }).prices;
  if (!source || typeof source !== "object" || Array.isArray(source)) return {};
  const out: ModelPriceMap = {};
  for (const [k, v] of Object.entries(source as Record<string, unknown>)) {
    const key = normalizeModelPriceKey(k);
    const price = sanitizePriceFcfa(v);
    if (key && price !== null) {
      out[key] = price;
    }
  }
  return out;
}

/** Retourne le tarif personnalisé d'un modèle s'il existe, sinon `null`. */
export function getCustomModelPrice(
  prices: ModelPriceMap | null | undefined,
  modelId?: string | null,
): number | null {
  if (!prices || !modelId) return null;
  const raw = String(modelId).trim();
  if (!raw) return null;

  const direct = prices[raw];
  if (typeof direct === "number" && Number.isFinite(direct)) return direct;

  const canonical = normalizeModelPriceKey(raw);
  if (canonical && typeof prices[canonical] === "number" && Number.isFinite(prices[canonical])) {
    return prices[canonical];
  }

  if (canonical.startsWith("custom:")) {
    const slug = canonical.slice("custom:".length);
    if (typeof prices[slug] === "number" && Number.isFinite(prices[slug])) {
      return prices[slug];
    }
  }

  return null;
}

/**
 * Retourne le tarif effectif d'un modèle en FCFA :
 * tarif personnalisé défini par l'admin s'il existe, sinon barème officiel du format.
 */
export function resolveModelPrice(
  modelId: string | null | undefined,
  kind?: string | null,
  prices?: ModelPriceMap | null,
): number {
  const custom = getCustomModelPrice(prices, modelId);
  if (custom !== null) return custom;
  return modelPriceFcfa(kind);
}

export interface KindPriceSummary {
  min: number;
  max: number;
  uniform: boolean;
  /** Ex. « 14 000 F » si tous identiques, sinon « dès 10 000 F » */
  shortLabel: string;
  /** Ex. « 14 000 » si tous identiques, sinon « 10 000 » */
  displayNumber: string;
  /** true si les modèles du format ont des prix différents (affiche « Dès ») */
  isFromPrice: boolean;
}

/** Calcule la fourchette de prix effective pour une liste de modèles d'un format donné. */
export function summarizeKindPricing(
  models: Array<{ id: string; kind?: string | null; type?: string | null; priceFcfa?: number | null }>,
  fallbackKind: InvitationKind,
  prices?: ModelPriceMap | null,
): KindPriceSummary {
  const fallback = modelPriceFcfa(fallbackKind);
  if (!models.length) {
    return {
      min: fallback,
      max: fallback,
      uniform: true,
      shortLabel: `${fallback.toLocaleString("fr-FR")} F`,
      displayNumber: fallback.toLocaleString("fr-FR"),
      isFromPrice: false,
    };
  }

  let min = Infinity;
  let max = -Infinity;
  for (const m of models) {
    const p =
      typeof m.priceFcfa === "number" && Number.isFinite(m.priceFcfa)
        ? m.priceFcfa
        : resolveModelPrice(m.id, m.kind ?? m.type ?? fallbackKind, prices);
    if (p < min) min = p;
    if (p > max) max = p;
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = fallback;
    max = fallback;
  }

  const uniform = min === max;
  const formattedMin = min.toLocaleString("fr-FR");
  return {
    min,
    max,
    uniform,
    shortLabel: uniform ? `${formattedMin} F` : `dès ${formattedMin} F`,
    displayNumber: formattedMin,
    isFromPrice: !uniform,
  };
}

let modelPricesCache: { data: ModelPriceMap; ts: number } | null = null;

export function invalidateModelPricesCache() {
  modelPricesCache = null;
}

try {
  registerInvalidator(invalidateModelPricesCache);
} catch {}

/**
 * Lit les tarifs personnalisés par modèle depuis Supabase (`invitation_model_defaults` -> `__model_pricing__`).
 * Fonctionne côté serveur comme côté client (RLS SELECT publique).
 */
export async function fetchModelPrices(
  supabase: SupabaseClient,
  force = false,
): Promise<ModelPriceMap> {
  const now = Date.now();
  if (!force && modelPricesCache && now - modelPricesCache.ts < 5000) {
    return modelPricesCache.data;
  }
  try {
    const { data, error } = await supabase
      .from(MODEL_DEFAULTS_TABLE)
      .select("content")
      .eq("model_id", MODEL_PRICING_ROW_ID)
      .maybeSingle();

    if (error) {
      return modelPricesCache?.data ?? {};
    }
    const prices = parseModelPriceMap(data?.content);
    modelPricesCache = { data: prices, ts: now };
    return prices;
  } catch {
    return modelPricesCache?.data ?? {};
  }
}
