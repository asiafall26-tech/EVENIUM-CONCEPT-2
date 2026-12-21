/**
 * Vitrine de la page d'accueil : les modèles en ligne, avec le nom, le classement et la couverture choisis
 * dans le studio des modèles. Les modèles importés publiés y figurent en premier (les plus récents).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { defaultClassification, mockInvitationModels, type InvitationModel } from "@/data/mock/invitations";
import { classificationOf, hiddenModelIds, MODEL_DEFAULTS_TABLE, modelCoverOf, modelNameOf, type ModelDefaultRow } from "@/lib/modelDefaults";
import { customModelId, customModelUrl, type CustomModelRow } from "@/lib/customModels";
import { resolveModelPrice, type ModelPriceMap } from "@/lib/modelPricing";
import { registerInvalidator } from "@/lib/syncService";

export const SHOWCASE_SIZE = 4;
/** Ligne réservée dans `invitation_model_defaults` pour le classement Top 4 choisi par l'admin. */
export const HOMEPAGE_SHOWCASE_ROW_ID = "__homepage_showcase__";

/** Extrait la liste ordonnée des IDs choisis par l'admin à partir d'un objet `content` brut. */
export function parsePinnedShowcaseIds(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  const ids = (raw as { model_ids?: unknown }).model_ids;
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of ids) {
    if (typeof item !== "string") continue;
    const clean = item.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= SHOWCASE_SIZE) break;
  }
  return out;
}

/** Extrait la liste ordonnée des IDs choisis par l'admin depuis un dictionnaire de lignes (si présent). */
export function getPinnedShowcaseIds(rows: Record<string, ModelDefaultRow>): string[] {
  return parsePinnedShowcaseIds(rows[HOMEPAGE_SHOWCASE_ROW_ID]?.content);
}

let pinnedShowcaseCache: { ids: string[]; ts: number } | null = null;

export function invalidatePinnedShowcaseCache() {
  pinnedShowcaseCache = null;
}

try {
  registerInvalidator(invalidatePinnedShowcaseCache);
} catch {}

/**
 * Lit directement la ligne réservée `__homepage_showcase__` dans `invitation_model_defaults`.
 * Indispensable car `fetchModelDefaults()` filtre les clés préfixées par `__`.
 */
export async function fetchPinnedShowcaseIds(supabase: SupabaseClient, force = false): Promise<string[]> {
  const now = Date.now();
  if (!force && pinnedShowcaseCache && now - pinnedShowcaseCache.ts < 5000) {
    return pinnedShowcaseCache.ids;
  }
  try {
    const { data, error } = await supabase
      .from(MODEL_DEFAULTS_TABLE)
      .select("content")
      .eq("model_id", HOMEPAGE_SHOWCASE_ROW_ID)
      .maybeSingle();
    if (error) {
      return pinnedShowcaseCache?.ids ?? [];
    }
    const ids = parsePinnedShowcaseIds(data?.content);
    pinnedShowcaseCache = { ids, ts: now };
    return ids;
  } catch {
    return pinnedShowcaseCache?.ids ?? [];
  }
}

/**
 * Retourne les 4 modèles à afficher dans la section « Collection · Nos modèles » de l'accueil :
 * 1. D'abord ceux désignés par l'admin, dans l'ordre exact choisi (#1 à #4).
 * 2. Si moins de 4 sont définis (ou si un modèle choisi a été masqué), complète avec `featureCoreEvents`.
 */
export function resolveFeaturedShowcase(
  allModels: InvitationModel[],
  pinnedIds: string[],
  limit = SHOWCASE_SIZE,
): InvitationModel[] {
  const byId = new Map<string, InvitationModel>();
  for (const m of allModels) {
    byId.set(m.id, m);
  }

  const chosen: InvitationModel[] = [];
  const used = new Set<string>();

  for (const id of pinnedIds) {
    const match = byId.get(id);
    if (match && !used.has(match.id)) {
      chosen.push(match);
      used.add(match.id);
      if (chosen.length >= limit) return chosen;
    }
  }

  for (const m of featureCoreEvents(allModels)) {
    if (!used.has(m.id)) {
      chosen.push(m);
      used.add(m.id);
      if (chosen.length >= limit) break;
    }
  }

  return chosen;
}

export function buildShowcase(
  rows: Record<string, ModelDefaultRow>,
  customs: CustomModelRow[],
  prices?: ModelPriceMap | null,
): InvitationModel[] {
  const hidden = hiddenModelIds(rows);
  const builtIn = mockInvitationModels
    .filter((m) => !hidden.has(m.id))
    .map((m) => {
      const c = classificationOf(rows[m.id], defaultClassification(m.id));
      return {
        ...m,
        name: modelNameOf(rows[m.id], m.name),
        thumbnail: modelCoverOf(rows[m.id], m.thumbnail),
        type: c.type,
        category: (c.events[0] ?? m.category) as InvitationModel["category"],
        events: c.events,
        priceFcfa: resolveModelPrice(m.id, c.type, prices),
      };
    });
  const imported: InvitationModel[] = customs
    .filter((m) => m.status === "published")
    .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
    .map((m) => {
      const id = customModelId(m.slug);
      return {
        id,
        name: m.name,
        type: m.invitation_type,
        category: (m.event_types?.[0] ?? "Mariage") as InvitationModel["category"],
        events: Array.isArray(m.event_types) ? m.event_types : [],
        thumbnail: m.cover_url || "/invit-velours-cover.jpg",
        isPremium: true,
        description: "Création exclusive Evenium, personnalisable de A à Z.",
        liveUrl: customModelUrl(m),
        priceFcfa: resolveModelPrice(id, m.invitation_type, prices),
      };
    });
  return [
    ...imported,
    ...builtIn,
  ];
}

const eventsOf = (m: InvitationModel): string[] =>
  (Array.isArray(m.events) && m.events.length ? m.events : [m.category]).map((e) => String(e || "").toLowerCase());

const isEvent = (m: InvitationModel, evt: string) => {
  const e = evt.toLowerCase();
  return eventsOf(m).some((x) => x === e || x.startsWith(e));
};

/** Cœur du marché en tête de la vitrine : mariage, puis baptême, puis le reste (ordre conservé). */
export function featureCoreEvents(models: InvitationModel[]): InvitationModel[] {
  const rank = (m: InvitationModel) =>
    m.type === "voeu" || m.type === "couple" || m.type === "mot_doux" ? 3 : isEvent(m, "mariage") ? 0 : isEvent(m, "baptême") ? 1 : 2;
  return models
    .map((m, i) => ({ m, i }))
    .sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i)
    .map((x) => x.m);
}
