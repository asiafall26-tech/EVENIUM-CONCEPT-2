import type { SupabaseClient } from "@supabase/supabase-js";
import { getInvitationModelName } from "@/data/mock/invitations";
import { CUSTOM_MODELS_TABLE, isCustomModelId, slugOfModelId } from "@/lib/customModels";
import { MODEL_DEFAULTS_TABLE } from "@/lib/modelDefaults";

/**
 * Construit un dictionnaire { modelId -> nom public paramétré dans le dashboard Admin }
 * à partir de `custom_invitation_models` et `invitation_model_defaults`.
 */
export async function fetchAdminModelNamesMap(client: SupabaseClient): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  try {
    const [customRes, defaultsRes] = await Promise.all([
      client.from(CUSTOM_MODELS_TABLE).select("slug, name"),
      client.from(MODEL_DEFAULTS_TABLE).select("model_id, name, content"),
    ]);

    for (const row of customRes.data || []) {
      const slug = String((row as { slug?: string }).slug || "").trim();
      const name = String((row as { name?: string }).name || "").trim();
      if (slug && name) {
        map.set(`custom:${slug}`, name);
        map.set(slug, name);
      }
    }

    for (const row of defaultsRes.data || []) {
      const id = String((row as { model_id?: string }).model_id || "").trim();
      if (!id || id.startsWith("__")) continue;
      const explicitName = String((row as { name?: string }).name || "").trim();
      const contentName = String(((row as { content?: { model_name?: string } | null }).content?.model_name) || "").trim();
      const resolved = explicitName || contentName;
      if (resolved) {
        map.set(id, resolved);
      }
    }
  } catch {
    /* fallback silencieux vers le catalogue par défaut */
  }
  return map;
}

/** Résout le nom public admin d'un modèle à partir de la map (ou repli propre). */
export function resolveModelNameFromMap(map: Map<string, string>, modelId?: string | null): string {
  if (!modelId) return "Invitation Evenium";
  const direct = map.get(modelId);
  if (direct) return direct;
  if (isCustomModelId(modelId)) {
    const slug = slugOfModelId(modelId);
    const bySlug = map.get(slug) || map.get(`custom:${slug}`);
    if (bySlug) return bySlug;
  }
  return getInvitationModelName(modelId);
}

/** Résout le nom public admin d'un seul modèle (côté serveur ou client). */
export async function resolveSingleAdminModelName(client: SupabaseClient, modelId?: string | null): Promise<string> {
  if (!modelId) return "Invitation Evenium";
  try {
    // 1. Nom personnalisé dans invitation_model_defaults
    const { data: defRow } = await client
      .from(MODEL_DEFAULTS_TABLE)
      .select("name, content")
      .eq("model_id", modelId)
      .maybeSingle();
    const defName = String(defRow?.name || (defRow?.content as { model_name?: string } | null)?.model_name || "").trim();
    if (defName) return defName;

    // 2. Nom du modèle dans custom_invitation_models
    const slug = isCustomModelId(modelId) ? slugOfModelId(modelId) : modelId;
    const { data: customRow } = await client
      .from(CUSTOM_MODELS_TABLE)
      .select("name")
      .eq("slug", slug)
      .maybeSingle();
    if (customRow?.name && String(customRow.name).trim()) {
      return String(customRow.name).trim();
    }
  } catch {
    /* fallback */
  }
  return getInvitationModelName(modelId);
}
