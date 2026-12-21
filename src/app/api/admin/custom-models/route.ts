import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/utils/supabase/server";
import { CUSTOM_MODELS_TABLE, CUSTOM_STORAGE_DIR, invalidateCustomModelsCache, storageKey } from "@/lib/customModels";
import { MODEL_DEFAULTS_TABLE, invalidateModelDefaultsCache } from "@/lib/modelDefaults";
import { invalidateModelPricesCache } from "@/lib/modelPricing";

export const dynamic = "force-dynamic";

function purgeSiteCaches() {
  invalidateCustomModelsCache();
  invalidateModelDefaultsCache();
  invalidateModelPricesCache();
  try {
    revalidatePath("/", "layout");
    revalidatePath("/invitations");
    revalidatePath("/create");
    revalidatePath("/apercu");
    revalidatePath("/dashboard", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/modeles");
    revalidatePath("/prestataire", "layout");
  } catch {
    // ignore
  }
}

const BUCKET = "evenium_assets";

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configuration Supabase manquante.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function isAdmin() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await admin().from("profiles").select("role").eq("id", user.id).single();
  return data?.role === "admin";
}

const SLUG = /^[a-z0-9-]{3,60}$/;
/** Chemin relatif sûr à l'intérieur du dossier du modèle */
const safePath = (p: string) =>
  typeof p === "string" && p.length > 0 && p.length < 300 && !p.startsWith("/") && !p.split("/").includes("..") && !/[\\\u0000-\u001f]/.test(p);

/**
 * POST { slug, paths } : adresses d'envoi signées pour déposer les fichiers d'un modèle importé
 * (envoi direct au stockage, sans limite de taille de requête).
 */
export async function POST(req: NextRequest) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: "Réservé à l'administrateur." }, { status: 403 });
    const { slug, paths } = (await req.json()) as { slug?: string; paths?: string[] };
    if (!slug || !SLUG.test(slug) || !Array.isArray(paths) || !paths.length || paths.length > 400 || !paths.every(safePath)) {
      return NextResponse.json({ error: "Fichiers du modèle invalides." }, { status: 400 });
    }
    const storage = admin().storage.from(BUCKET);
    const signed = await Promise.all(
      paths.map(async (p) => {
        const full = `${CUSTOM_STORAGE_DIR}/${slug}/${storageKey(p)}`;
        const { data, error } = await storage.createSignedUploadUrl(full, { upsert: true });
        if (error || !data) throw new Error(error?.message ?? "Signature impossible");
        return { path: p, fullPath: full, token: data.token };
      })
    );
    return NextResponse.json({ files: signed });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur serveur." }, { status: 500 });
  }
}

/** Liste récursive des fichiers d'un dossier du stockage */
async function listAll(dir: string): Promise<string[]> {
  const storage = admin().storage.from(BUCKET);
  const out: string[] = [];
  const { data } = await storage.list(dir, { limit: 1000 });
  for (const item of data ?? []) {
    const path = `${dir}/${item.name}`;
    if (item.id) out.push(path);
    else out.push(...(await listAll(path)));
  }
  return out;
}

/** DELETE ?slug= : supprime le modèle importé et ses fichiers */
export async function DELETE(req: NextRequest) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: "Réservé à l'administrateur." }, { status: 403 });
    const slug = req.nextUrl.searchParams.get("slug") ?? "";
    if (!SLUG.test(slug)) return NextResponse.json({ error: "Modèle invalide." }, { status: 400 });
    const files = await listAll(`${CUSTOM_STORAGE_DIR}/${slug}`);
    if (files.length) await admin().storage.from(BUCKET).remove(files);
    const { error } = await admin().from(CUSTOM_MODELS_TABLE).delete().eq("slug", slug);
    if (error) throw new Error(error.message);

    // Enregistrer un tombstone d'exclusion définitive pour neutraliser tout retour intempestif
    try {
      await admin().from(MODEL_DEFAULTS_TABLE).upsert([
        { model_id: `custom:${slug}`, content: { model_deleted: true }, is_hidden: true, updated_at: new Date().toISOString() },
        { model_id: slug, content: { model_deleted: true }, is_hidden: true, updated_at: new Date().toISOString() },
        { model_id: `invit-${slug}`, content: { model_deleted: true }, is_hidden: true, updated_at: new Date().toISOString() }
      ], { onConflict: "model_id" });
    } catch { }

    purgeSiteCaches();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur serveur." }, { status: 500 });
  }
}

/**
 * PATCH { slug, patch } : met à jour le modèle ou son contenu (sans limite de sérialisation React Flight)
 */
export async function PATCH(req: NextRequest) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: "Réservé à l'administrateur." }, { status: 403 });
    const { slug, patch } = (await req.json()) as { slug?: string; patch?: any };
    if (!slug || !SLUG.test(slug) || !patch || typeof patch !== "object") {
      return NextResponse.json({ error: "Données du modèle invalides." }, { status: 400 });
    }
    const { error } = await admin()
      .from(CUSTOM_MODELS_TABLE)
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("slug", slug);
    if (error) throw new Error(error.message);
    purgeSiteCaches();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur serveur." }, { status: 500 });
  }
}

/**
 * PUT { ...row } : enregistre un nouveau modèle importé
 */
export async function PUT(req: NextRequest) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: "Réservé à l'administrateur." }, { status: 403 });
    const row = (await req.json()) as any;
    if (!row || !row.slug || !SLUG.test(row.slug)) {
      return NextResponse.json({ error: "Données du modèle invalides." }, { status: 400 });
    }
    const { error } = await admin().from(CUSTOM_MODELS_TABLE).insert(row);
    if (error) throw new Error(error.message);
    purgeSiteCaches();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur serveur." }, { status: 500 });
  }
}
