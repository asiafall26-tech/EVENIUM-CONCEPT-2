/**
 * Modèles d'invitation importés par l'admin (ZIP ou HTML) dans le studio des modèles.
 * Les fichiers sont servis par /m/<slug>/…, les éléments modifiables portent `data-ev-field`
 * et reçoivent leurs valeurs par messages (public/ev-runtime.js).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InvitationKind } from "@/lib/modelDefaults";
import { googleFontHrefs, styleCss, styleFonts, type InvitationStyle, type PartSelectors } from "@/lib/invitationStyle";
import { broadcastChange, registerInvalidator } from "@/lib/syncService";

/** Valeurs réservées : style (polices, couleurs) et musique d'ambiance ajoutée dans le studio */
export const STYLE_KEY = "__style";
export const MUSIC = { url: "__music", title: "__music_title", start: "__music_start", end: "__music_end" } as const;

export const CUSTOM_MODELS_TABLE = "custom_invitation_models";
export const CUSTOM_PREFIX = "custom:";
export const CUSTOM_STORAGE_DIR = "custom-models";

export type CustomFieldType = "text" | "image" | "audio" | "video" | "link" | "color";

export interface CustomField {
  id: string;
  type: CustomFieldType;
  label: string;
  /** valeur d'origine dans le fichier */
  original: string;
  /** le client peut-il le modifier ? */
  clientEditable: boolean;
  /** texte long (paragraphe) */
  multiline?: boolean;
  /** section de la page (menus du studio) */
  section?: number;
  sectionTitle?: string;
}

export type CustomValues = Record<string, any>;

export type CustomStatus = "draft" | "published" | "hidden";

export interface CustomModelRow {
  slug: string;
  name: string;
  entry: string;
  fields: CustomField[];
  content: CustomValues;
  draft_content: CustomValues | null;
  cover_url: string | null;
  invitation_type: InvitationKind;
  event_types: string[];
  status: CustomStatus;
  updated_at: string;
  published_at: string | null;
}

export const BUILTIN_CUSTOM_MODELS: CustomModelRow[] = [
  {
    slug: "mariage-grace",
    name: "Grâce & Emmanuel · Lin & Or",
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: "/invitations/mariage-grace/ouverture.jpg",
    invitation_type: "animée",
    event_types: ["Mariage", "Anniversaire de mariage", "Fiançailles"],
    status: "published",
    updated_at: "2026-12-02T14:30:00.000Z",
    published_at: "2026-12-02T14:30:00.000Z",
  },
  {
    slug: "notre-histoire",
    name: "Aminata & Moussa · Notre histoire",
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: "/invitations/notre-histoire/holo.jpg",
    invitation_type: "animée",
    event_types: ["Mariage", "Anniversaire de mariage", "Couple"],
    status: "published",
    updated_at: "2026-11-26T17:00:00.000Z",
    published_at: "2026-11-26T17:00:00.000Z",
  },
  {
    slug: "horizon",
    name: "Cheikh & Aïssatou · Horizon",
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: "/invitations/horizon/poster.jpg",
    invitation_type: "animée",
    event_types: ["Mariage", "Anniversaire de mariage", "Fiançailles"],
    status: "published",
    updated_at: "2026-11-26T17:00:00.000Z",
    published_at: "2026-11-26T17:00:00.000Z",
  },
  {
    slug: "velours-or",
    name: "Fatou & Ibrahima · Velours & Or",
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: "/invitations/velours-or/hero.jpg",
    invitation_type: "animée",
    event_types: ["Mariage", "Anniversaire de mariage", "Gala", "Soirée"],
    status: "published",
    updated_at: "2026-11-26T17:00:00.000Z",
    published_at: "2026-11-26T17:00:00.000Z",
  },
  {
    slug: "conference",
    name: "Forum Leadership & Innovation",
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: "/invitations/conference/panel-carre.jpg",
    invitation_type: "animée",
    event_types: ["Corporate", "Conférence", "Gala", "Graduation"],
    status: "published",
    updated_at: "2026-11-26T17:00:00.000Z",
    published_at: "2026-11-26T17:00:00.000Z",
  },
  {
    slug: "passport",
    name: "Wedding Passport · Tropical",
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: "/invitations/passport/img0.jpg",
    invitation_type: "animée",
    event_types: ["Mariage", "Anniversaire", "Enterrement de vie de jeune fille", "Picnic"],
    status: "published",
    updated_at: "2026-11-26T17:00:00.000Z",
    published_at: "2026-11-26T17:00:00.000Z",
  },
];

export const isCustomModelId = (id?: string | null) =>
  !!id && (
    id.startsWith(CUSTOM_PREFIX) ||
    id.startsWith("invit-mariage-grace") ||
    id.startsWith("invit-notre-histoire") ||
    id.startsWith("invit-horizon") ||
    id.startsWith("invit-velours-or") ||
    id.startsWith("invit-conference") ||
    id.startsWith("invit-passport")
  );

export const customModelId = (slug: string) => `${CUSTOM_PREFIX}${slug}`;

export const slugOfModelId = (id: string) => {
  if (id.startsWith(CUSTOM_PREFIX)) return id.slice(CUSTOM_PREFIX.length);
  if (id.startsWith("invit-")) return id.slice("invit-".length);
  return id;
};

/** Adresse de la page du modèle (servie par /m/<slug>/…) */
export const customModelUrl = (m: Pick<CustomModelRow, "slug" | "entry">) => `/m/${m.slug}/${m.entry}`;

/** Valeurs complètes : celles données, sinon celles d'origine du fichier. */
export function customValues(fields: CustomField[], ...layers: (CustomValues | null | undefined)[]): CustomValues {
  const out: CustomValues = {};
  for (const f of fields || []) out[f.id] = f.original;
  for (const layer of layers) {
    if (layer && typeof layer === "object") {
      for (const [k, v] of Object.entries(layer)) {
        if (v !== undefined) out[k] = v;
      }
    }
  }
  return out;
}

/** Contenu enregistré sur un événement qui utilise un modèle importé */
export interface CustomEventContent {
  values: CustomValues;
}

const isMissingTable = (e: { code?: string; message?: string }) =>
  e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message ?? "");

let customModelsCache: { published: CustomModelRow[] | null; all: CustomModelRow[] | null; timestamp: number } = {
  published: null,
  all: null,
  timestamp: 0,
};

export function invalidateCustomModelsCache() {
  customModelsCache = { published: null, all: null, timestamp: 0 };
}

try {
  registerInvalidator(invalidateCustomModelsCache);
} catch {}

const LIGHT_CUSTOM_COLUMNS = "slug, name, entry, cover_url, invitation_type, event_types, status, created_at, published_at";

export async function fetchCustomModels(
  supabase: SupabaseClient,
  opts: { publishedOnly?: boolean; force?: boolean; full?: boolean } = {}
): Promise<CustomModelRow[]> {
  const now = Date.now();
  const cacheKey = opts.publishedOnly ? "published" : "all";
  if (!opts.force && !opts.full && customModelsCache[cacheKey] && now - customModelsCache.timestamp < 5000) {
    return customModelsCache[cacheKey]!;
  }
  try {
    const selectCols = opts.full ? "*" : LIGHT_CUSTOM_COLUMNS;
    let q = supabase.from(CUSTOM_MODELS_TABLE).select(selectCols).order("published_at", { ascending: false, nullsFirst: false });
    if (opts.publishedOnly) q = q.eq("status", "published");
    const { data, error } = await q;
    if (error) {
      console.warn("fetchCustomModels db error:", error);
      return BUILTIN_CUSTOM_MODELS.filter((m) => !opts.publishedOnly || m.status === "published");
    }

    const dbList = ((data as any[]) || []).map((r) => ({
      slug: r.slug,
      name: r.name,
      entry: r.entry,
      cover_url: r.cover_url ?? null,
      invitation_type: r.invitation_type ?? "animée",
      event_types: Array.isArray(r.event_types) ? r.event_types : [],
      status: r.status,
      created_at: r.created_at,
      published_at: r.published_at ?? null,
      updated_at: r.updated_at ?? r.created_at,
      fields: r.fields ?? [],
      content: r.content ?? {},
      draft_content: r.draft_content ?? null,
    })) as CustomModelRow[];

    // La base de données est la source de vérité absolue. Les modèles supprimés par l'admin ne sont JAMAIS réinjectés.
    const resultList = dbList;

    if (!opts.full) {
      customModelsCache[cacheKey] = resultList;
      customModelsCache.timestamp = now;
    }
    return resultList;
  } catch (err) {
    console.warn("fetchCustomModels error:", err);
    return BUILTIN_CUSTOM_MODELS.filter((m) => !opts.publishedOnly || m.status === "published");
  }
}

export async function fetchCustomModel(supabase: SupabaseClient, slug: string): Promise<CustomModelRow | null> {
  try {
    const { data, error } = await supabase.from(CUSTOM_MODELS_TABLE).select("*").eq("slug", slug).maybeSingle();
    if (!error && data) return data as CustomModelRow;
  } catch {}
  return BUILTIN_CUSTOM_MODELS.find((m) => m.slug === slug) ?? null;
}

export async function saveCustomModel(supabase: SupabaseClient, slug: string, patch: Partial<CustomModelRow>) {
  const { error } = await supabase
    .from(CUSTOM_MODELS_TABLE)
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("slug", slug);
  if (error) throw new Error(isMissingTable(error) ? "Exécutez d'abord le script supabase_custom_models.sql dans Supabase." : error.message);
  invalidateCustomModelsCache();
  broadcastChange("models");
}

export async function insertCustomModel(supabase: SupabaseClient, row: Omit<CustomModelRow, "updated_at" | "published_at" | "draft_content">) {
  const { error } = await supabase.from(CUSTOM_MODELS_TABLE).insert(row);
  if (error) throw new Error(isMissingTable(error) ? "Exécutez d'abord le script supabase_custom_models.sql dans Supabase." : error.message);
  invalidateCustomModelsCache();
  broadcastChange("models");
}

/** Petit identifiant lisible et unique pour le dossier du modèle */
export function makeSlug(name: string) {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "modele";
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Nom de stockage d'un fichier du modèle : les segments aux caractères spéciaux (accents, espaces…)
 * sont encodés, de façon identique à l'envoi et à la lecture.
 */
export function storageKey(path: string) {
  return path
    .split("/")
    .map((seg) =>
      /^[A-Za-z0-9._()-]+$/.test(seg)
        ? seg
        : "x-" + Array.from(new TextEncoder().encode(seg), (b) => b.toString(16).padStart(2, "0")).join("")
    )
    .join("/");
}

/** Carte statique : les musiques du modèle sont coupées. */
export function withoutMusicValues(fields: CustomField[], values: CustomValues): CustomValues {
  const out = { ...values };
  for (const f of fields) if (f.type === "audio") out[f.id] = "";
  out[MUSIC.url] = "";
  return out;
}

/** Catégories de texte d'une page importée (balises, quelle que soit leur classe) */
const IMPORTED_SELECTORS: PartSelectors = {
  names: ["h1"],
  titles: ["h2", "h3", "h4"],
  labels: ["small", "label", "time"],
  numbers: [],
  body: ["p", "li", "blockquote", "td", "figcaption"],
  buttons: ["button", "a"],
};

export function parseStyle(values: CustomValues): InvitationStyle | undefined {
  try {
    return values[STYLE_KEY] ? (JSON.parse(values[STYLE_KEY]) as InvitationStyle) : undefined;
  } catch {
    return undefined;
  }
}

/** Règles CSS et polices à injecter dans la page du modèle */
export function styleMessage(values: CustomValues) {
  const style = parseStyle(values);
  return { css: styleCss(style, "body", IMPORTED_SELECTORS), fonts: googleFontHrefs(styleFonts(style)) };
}

/* ---------- Rubriques : suppression et ajout par l'organisateur ---------- */

/** Rubriques de la page supprimées (numéros de section) */
export const HIDDEN_KEY = "__hidden";
/** Rubriques ajoutées */
export const RUBRIQUES_KEY = "__rubriques";

export interface AddedRubrique {
  id: string;
  title: string;
  text: string;
  image: string;
  /** numéro de la section après laquelle elle s'affiche (vide = à la fin) */
  after: string;
}

const readJson = <T,>(v: string | undefined, fallback: T): T => {
  try {
    const x = JSON.parse(v || "null");
    return x ?? fallback;
  } catch {
    return fallback;
  }
};

export const hiddenSections = (values: CustomValues): string[] => readJson<unknown[]>(values[HIDDEN_KEY], []).map(String);
export const addedRubriques = (values: CustomValues): AddedRubrique[] =>
  readJson<AddedRubrique[]>(values[RUBRIQUES_KEY], []).filter((r) => r && typeof r === "object" && r.id);
