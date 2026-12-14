import webpush from "web-push";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { MODEL_DEFAULTS_TABLE } from "@/lib/modelDefaults";

const VAPID_KEY = "__evenium_vapid_keys_v3__";
const OLD_VAPID_KEY = "__evenium_vapid_keys_v2__";
const SUBS_KEY = "__evenium_push_subs_v2__";

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface StoredPushSub {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_type?: string;
  updated_at?: string;
}

let cachedKeys: VapidKeys | null = null;

/**
 * Retourne la paire de clés VAPID active stockée en base Supabase (partagée automatiquement
 * entre evenium-concept-2, evenium-izi-saas et localhost — aucune variable Vercel requise).
 * Génère automatiquement une paire propre au premier appel.
 */
export async function getVapidKeys(forceRefresh = false): Promise<VapidKeys> {
  if (cachedKeys && !forceRefresh) return cachedKeys;

  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from(MODEL_DEFAULTS_TABLE)
    .select("content")
    .eq("model_id", VAPID_KEY)
    .maybeSingle();

  const saved = data?.content as Partial<VapidKeys> | null | undefined;
  if (saved?.publicKey && saved?.privateKey) {
    cachedKeys = {
      publicKey: String(saved.publicKey).trim(),
      privateKey: String(saved.privateKey).trim(),
      subject: String(saved.subject || "mailto:contact@evenium.com").trim(),
    };
    return cachedKeys;
  }

  // Première initialisation propre : insertion sans écraser en cas de requêtes concurrentes, puis relecture canonique
  const fresh = webpush.generateVAPIDKeys();
  const next: VapidKeys = {
    publicKey: fresh.publicKey,
    privateKey: fresh.privateKey,
    subject: "mailto:contact@evenium.com",
  };
  await admin.from(MODEL_DEFAULTS_TABLE).upsert(
    {
      model_id: VAPID_KEY,
      content: next,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "model_id", ignoreDuplicates: true },
  );
  await admin.from(MODEL_DEFAULTS_TABLE).delete().eq("model_id", OLD_VAPID_KEY);

  const { data: canonical } = await admin
    .from(MODEL_DEFAULTS_TABLE)
    .select("content")
    .eq("model_id", VAPID_KEY)
    .maybeSingle();
  const canonicalSaved = canonical?.content as Partial<VapidKeys> | null | undefined;
  if (canonicalSaved?.publicKey && canonicalSaved?.privateKey) {
    cachedKeys = {
      publicKey: String(canonicalSaved.publicKey).trim(),
      privateKey: String(canonicalSaved.privateKey).trim(),
      subject: String(canonicalSaved.subject || "mailto:contact@evenium.com").trim(),
    };
    return cachedKeys;
  }

  cachedKeys = next;
  return next;
}

/** Lecture des abonnements stockés dans la clé de repli JSON (zéro dépendance SQL). */
async function readFallbackSubs(): Promise<StoredPushSub[]> {
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from(MODEL_DEFAULTS_TABLE)
    .select("content")
    .eq("model_id", SUBS_KEY)
    .maybeSingle();
  const list = (data?.content as { items?: StoredPushSub[] } | null)?.items;
  return Array.isArray(list) ? list : [];
}

async function writeFallbackSubs(items: StoredPushSub[]): Promise<void> {
  const admin = getSupabaseAdmin();
  await admin.from(MODEL_DEFAULTS_TABLE).upsert(
    {
      model_id: SUBS_KEY,
      content: { items },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "model_id" },
  );
}

/** Enregistre un abonnement Push (table `push_subscriptions` si présente, sinon stockage JSON Supabase). */
export async function savePushSubscription(sub: Omit<StoredPushSub, "id" | "updated_at">): Promise<void> {
  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();

  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: sub.user_id,
      endpoint: sub.endpoint,
      p256dh: sub.p256dh,
      auth: sub.auth,
      device_type: sub.device_type || "unknown",
      updated_at: now,
    },
    { onConflict: "endpoint" },
  );

  // Sauvegarde aussi dans le stockage fiable de secours si la table SQL n'existe pas ou échoue
  if (error) {
    const items = await readFallbackSubs();
    const filtered = items.filter((x) => x.endpoint !== sub.endpoint);
    filtered.push({
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      user_id: sub.user_id,
      endpoint: sub.endpoint,
      p256dh: sub.p256dh,
      auth: sub.auth,
      device_type: sub.device_type || "unknown",
      updated_at: now,
    });
    await writeFallbackSubs(filtered);
  }
}

/** Liste tous les abonnements actifs d'un utilisateur (fusionne table + secours sans doublon). */
export async function listPushSubscriptions(userId: string): Promise<StoredPushSub[]> {
  const admin = getSupabaseAdmin();
  const byEndpoint = new Map<string, StoredPushSub>();

  const { data, error } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth, device_type, updated_at")
    .eq("user_id", userId);

  if (!error && Array.isArray(data)) {
    for (const row of data) {
      byEndpoint.set(row.endpoint, row as StoredPushSub);
    }
  }

  const fallback = await readFallbackSubs();
  for (const row of fallback) {
    if (row.user_id === userId && !byEndpoint.has(row.endpoint)) {
      byEndpoint.set(row.endpoint, row);
    }
  }

  return Array.from(byEndpoint.values());
}

/** Supprime un abonnement par endpoint. */
export async function deletePushSubscriptionByEndpoint(endpoint: string): Promise<void> {
  const admin = getSupabaseAdmin();
  await admin.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const fallback = await readFallbackSubs();
  const next = fallback.filter((x) => x.endpoint !== endpoint);
  if (next.length !== fallback.length) await writeFallbackSubs(next);
}

/** Supprime tous les anciens abonnements d'un utilisateur (pour repartir à zéro proprement). */
export async function clearPushSubscriptionsForUser(userId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  await admin.from("push_subscriptions").delete().eq("user_id", userId);
  const fallback = await readFallbackSubs();
  const next = fallback.filter((x) => x.user_id !== userId);
  if (next.length !== fallback.length) await writeFallbackSubs(next);
}
