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

/** Modèle de base de la nouvelle collection : « Loy · Lin & Or » (public/invitations/loy) */
export const LOY_SLUG = "loy";

export const BUILTIN_CUSTOM_MODELS: CustomModelRow[] = [
  {
    slug: LOY_SLUG,
    name: "Loy · Lin & Or",
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: "/invitations/loy/media/ouverture.jpg",
    invitation_type: "animée",
    event_types: ["Mariage", "Fiançailles", "Anniversaire de mariage"],
    status: "published",
    updated_at: "2026-12-02T18:00:00.000Z",
    published_at: "2026-12-02T18:00:00.000Z",
  },
];

/** Lot du 03/12/26 : baptêmes + invitation royale (public/invitations/<slug>, reliés par public/ev-studio.js) */
const LOT_031226: { slug: string; name: string; cover: string; events: string[]; kind?: InvitationKind }[] = [
  { slug: "bapteme-lumiere-de-nour", name: "Baptême · Lumière de Nour", cover: "/invitations/bapteme-lumiere-de-nour/assets/debut.jpg", events: ["Baptême"] },
  { slug: "bapteme-ngente-dore", name: "Baptême · Ngénte Doré", cover: "/invitations/bapteme-ngente-dore/ngente-debut.jpg", events: ["Baptême"] },
  { slug: "bapteme-noir-or", name: "Baptême · Noir & Or", cover: "/invitations/bapteme-noir-or/ecrin-debut.jpg", events: ["Baptême"] },
  { slug: "bapteme-nounours-bleu", name: "Baptême · Nounours Bleu", cover: "/invitations/bapteme-nounours-bleu/debut-garcon.jpg", events: ["Baptême"] },
  { slug: "bapteme-nounours-rose", name: "Baptême · Nounours Rose", cover: "/invitations/bapteme-nounours-rose/debut.jpg", events: ["Baptême"] },
  { slug: "bapteme-faire-part", name: "Baptême · Faire-part", cover: "/invitations/bapteme-faire-part/assets/debut.jpg", events: ["Baptême"] },
  { slug: "invitation-royale-aicha-moussa", name: "Invitation royale · Aïcha & Moussa", cover: "/invitations/invitation-royale-aicha-moussa/media/religieux.jpg", events: ["Mariage"] },
  // Rendez-vous (formule Couple) et vœux
  { slug: "rdv-brunch-signature", name: "Rendez-vous · Le Brunch Signature", cover: "/invitations/rdv-brunch-signature/media/terrasse.jpg", events: ["Couple", "Brunch"], kind: "couple" },
  { slug: "rdv-rendez-vous-surprise", name: "Rendez-vous surprise", cover: "/invitations/rdv-rendez-vous-surprise/pique-nique.jpg", events: ["Couple"], kind: "couple" },
  { slug: "voeux-anniversaire-princesse", name: "Vœux · Joyeux anniversaire ma princesse", cover: "/invitations/voeux-anniversaire-princesse/photo1.jpg", events: ["Anniversaire"], kind: "voeu" },
];
BUILTIN_CUSTOM_MODELS.push(
  ...LOT_031226.map((m) => ({
    slug: m.slug,
    name: m.name,
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: m.cover,
    invitation_type: (m.kind ?? "animée") as InvitationKind,
    event_types: m.events,
    status: "published" as CustomStatus,
    updated_at: "2026-12-03T12:00:00.000Z",
    published_at: "2026-12-03T12:00:00.000Z",
  }))
);

/** Lot du 07/12/26 : modèles HTML branchés sur l'éditeur guidé commun (public/ev-studio.js). */
const LOT_071226: { slug: string; name: string; cover: string; events: string[] }[] = [
  { slug: "bapteme-gabriel", name: "Baptême · Gabriel", cover: "/invitations/bapteme-gabriel/bapteme.jpg", events: ["Baptême"] },
  { slug: "bapteme-goutte-de-lumiere", name: "Baptême · Une goutte de lumière", cover: "/invitations/bapteme-goutte-de-lumiere/ciel.jpg", events: ["Baptême"] },
  { slug: "evjf-alice", name: "EVJF · Alice", cover: "/invitations/evjf-alice/rideau.jpg", events: ["Enterrement de vie de jeune fille"] },
  { slug: "mariage-vip-ines-malick", name: "Mariage VIP · Inès & Malick", cover: "/invitations/mariage-vip-ines-malick/ouverture.jpg", events: ["Mariage"] },
  { slug: "mariage-ariane-joel", name: "Mariage · Ariane & Joël", cover: "/invitations/mariage-ariane-joel/ouverture.jpg", events: ["Mariage"] },
  { slug: "mariage-aida-moustapha", name: "Mariage · Aïda & Moustapha", cover: "/invitations/mariage-aida-moustapha/mosquee.jpg", events: ["Mariage"] },
  { slug: "mariage-le-pass", name: "Mariage · Le Pass", cover: "/invitations/mariage-le-pass/portes.jpg", events: ["Mariage"] },
  { slug: "mariage-rose-fatou-ibrahima", name: "Mariage · Fatou & Ibrahima · Rose", cover: "/invitations/mariage-rose-fatou-ibrahima/portes.jpg", events: ["Mariage"] },
];
BUILTIN_CUSTOM_MODELS.push(
  ...LOT_071226.map((m) => ({
    slug: m.slug,
    name: m.name,
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: m.cover,
    invitation_type: "animée" as InvitationKind,
    event_types: m.events,
    status: "published" as CustomStatus,
    updated_at: "2026-12-07T12:00:00.000Z",
    published_at: "2026-12-07T12:00:00.000Z",
  }))
);

/** Lot du 15/12/26 : mariage d'Awa & Mustapha, deux versions (l'épurée reprend la vidéo et les photos de la porte dorée) */
const LOT_151226: { slug: string; name: string; cover: string; events: string[]; kind?: InvitationKind }[] = [
  { slug: "mariage-awa-mustapha", name: "Mariage · Awa & Mustapha · La porte dorée", cover: "/invitations/mariage-awa-mustapha/scene1.jpg", events: ["Mariage"] },
  { slug: "mariage-awa-mustapha-epure", name: "Mariage · Awa & Mustapha · Blanc & or", cover: "/invitations/mariage-awa-mustapha/scene3.jpg", events: ["Mariage"] },
  // Lot 2 du 15/12/26
  { slug: "mariage-awa-mustapha-programme", name: "Mariage · Awa & Mustapha · Le programme", cover: "/invitations/mariage-awa-mustapha-programme/mosquee.jpg", events: ["Mariage"] },
  { slug: "mariage-chretien-alliances", name: "Mariage chrétien · Grâce & Emmanuel · Les alliances rose doré", cover: "/invitations/mariage-chretien-alliances/maries.jpg", events: ["Mariage"] },
  { slug: "mariage-musulman-alliances-or", name: "Mariage musulman · Khady & Cheikh · Les alliances d'or", cover: "/invitations/mariage-musulman-alliances-or/maries.jpg", events: ["Mariage"] },
  { slug: "mariage-pass-blanc-beige", name: "Mariage · Grâce & Emmanuel · Le Pass blanc et beige", cover: "/invitations/mariage-pass-blanc-beige/affiche.jpg", events: ["Mariage"] },
  { slug: "mariage-mariama-ousmane-alliances", name: "Mariage · Mariama & Ousmane · Les alliances rose doré", cover: "/invitations/mariage-mariama-ousmane-alliances/maries.jpg", events: ["Mariage"] },
  { slug: "mariage-ines-david-rose-rouge", name: "Mariage · Inès & David · La rose rouge", cover: "/invitations/mariage-ines-david-rose-rouge/mer.jpg", events: ["Mariage"] },
  { slug: "bapteme-eau-lumiere", name: "Baptême · Gabriel · L'eau et la lumière", cover: "/invitations/bapteme-eau-lumiere/bapteme.jpg", events: ["Baptême"] },
  { slug: "bapteme-berceau-de-lune", name: "Baptême · Safiya · Le berceau de lune", cover: "/invitations/bapteme-berceau-de-lune/berceau.jpg", events: ["Baptême"] },
  { slug: "rdv-message-pour-toi", name: "Rendez-vous · Un message pour toi", cover: "/invitations/rdv-message-pour-toi/diner.jpg", events: ["Couple"], kind: "couple" },
];
BUILTIN_CUSTOM_MODELS.push(
  ...LOT_151226.map((m) => ({
    slug: m.slug,
    name: m.name,
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: m.cover,
    invitation_type: (m.kind ?? "animée") as InvitationKind,
    event_types: m.events,
    status: "published" as CustomStatus,
    updated_at: "2026-12-15T12:00:00.000Z",
    published_at: "2026-12-15T12:00:00.000Z",
  }))
);

/** Lot du 16/12/26 : un mariage animé, des vœux, des mots doux et deux rendez-vous en couple (réponses via le site) */
const LOT_161226: { slug: string; name: string; cover: string; events: string[]; kind?: InvitationKind }[] = [
  { slug: "mariage-dieynaba-lamine-palace", name: "Dieynaba & Lamine · La clé du palace", cover: "/invitations/mariage-dieynaba-lamine-palace/arrivee.jpg", events: ["Mariage"] },
  { slug: "voeux-mariage-adja", name: "Vœux de mariage · Adja & Cheikh", cover: "/invitations/voeux-mariage-adja/maries.jpg", events: ["Mariage"], kind: "voeu" },
  { slug: "voeux-bapteme-inaya", name: "Vœux de baptême · Inaya", cover: "/invitations/voeux-bapteme-inaya/ourson0.jpg", events: ["Baptême"], kind: "voeu" },
  { slug: "voeux-anniv-mamadou", name: "Joyeux anniversaire · Mamadou", cover: "/invitations/voeux-anniv-mamadou/fete.jpg", events: ["Anniversaire"], kind: "voeu" },
  { slug: "voeux-anniv-rokhaya", name: "Joyeux anniversaire · Rokhaya", cover: "/invitations/voeux-anniv-rokhaya/fete.jpg", events: ["Anniversaire"], kind: "voeu" },
  { slug: "mot-doux-coin-du-feu", name: "Au coin du feu · Seynabou", cover: "/invitations/mot-doux-coin-du-feu/couple.jpg", events: ["Couple"], kind: "mot_doux" },
  { slug: "mot-doux-coumba", name: "Un mot doux · Coumba", cover: "/invitations/mot-doux-coumba/bouquet.jpg", events: ["Couple"], kind: "mot_doux" },
  { slug: "rdv-medaillon-yasmine-karim", name: "Le médaillon · Yasmine & Karim", cover: "/invitations/rdv-medaillon-yasmine-karim/soiree.jpg", events: ["Couple"], kind: "couple" },
  { slug: "rdv-soiree-avec-toi", name: "Une soirée avec toi · Aïda & Malick", cover: "/invitations/rdv-soiree-avec-toi/bouquet.jpg", events: ["Couple"], kind: "couple" },
  // Lot 2 du 16/12/26 : cartes statiques (textes éditables posés sur le visuel, réponses via le site, sans audio)
  { slug: "carte-mariage-musulman-blanc-or", name: "Carte · Mariage musulman · Blanc & or", cover: "/invitations/carte-mariage-musulman-blanc-or/photo.jpg", events: ["Mariage"], kind: "carte" },
  { slug: "carte-mariage-musulman-bleu-nuit", name: "Carte · Mariage musulman · Bleu nuit & or", cover: "/invitations/carte-mariage-musulman-bleu-nuit/photo.jpg", events: ["Mariage"], kind: "carte" },
  { slug: "carte-mariage-eglise-creme", name: "Carte · Mariage à l'église · Crème & or", cover: "/invitations/carte-mariage-eglise-creme/photo.jpg", events: ["Mariage"], kind: "carte" },
  { slug: "carte-mariage-eglise-classique", name: "Carte · Mariage à l'église · Classique", cover: "/invitations/carte-mariage-eglise-classique/photo.jpg", events: ["Mariage"], kind: "carte" },
  { slug: "carte-bapteme-eva-maria", name: "Carte · Baptême · Eva Maria", cover: "/invitations/carte-bapteme-eva-maria/apercu.jpg", events: ["Baptême"], kind: "carte" },
  { slug: "carte-bapteme-elian", name: "Carte · Baptême · Elian", cover: "/invitations/carte-bapteme-elian/apercu.jpg", events: ["Baptême"], kind: "carte" },
  { slug: "carte-aqiqah-fille", name: "Carte · Aqiqah · Notre fille", cover: "/invitations/carte-aqiqah-fille/apercu.jpg", events: ["Baptême"], kind: "carte" },
  { slug: "carte-aqiqah-garcon", name: "Carte · Aqiqah · Notre fils", cover: "/invitations/carte-aqiqah-garcon/apercu.jpg", events: ["Baptême"], kind: "carte" },
];
BUILTIN_CUSTOM_MODELS.push(
  ...LOT_161226.map((m) => ({
    slug: m.slug,
    name: m.name,
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: m.cover,
    invitation_type: (m.kind ?? "animée") as InvitationKind,
    event_types: m.events,
    status: "published" as CustomStatus,
    updated_at: "2026-12-16T12:00:00.000Z",
    published_at: "2026-12-16T12:00:00.000Z",
  }))
);

/** Lot du 23/12/26 : sept mariages (questions aux invités modifiables, réponses via le site) */
const LOT_231226: { slug: string; name: string; cover: string; events: string[]; kind?: InvitationKind }[] = [
  { slug: "mariage-aissatou-ibrahima-champagne", name: "Mariage · Aïssatou & Ibrahima · Champagne et or", cover: "/invitations/mariage-aissatou-ibrahima-champagne/ouverture0.jpg", events: ["Mariage"] },
  { slug: "mariage-aissatou-ibrahima-croissant", name: "Mariage · Aïssatou & Ibrahima · Nuit du croissant", cover: "/invitations/mariage-aissatou-ibrahima-croissant/boucle0.jpg", events: ["Mariage"] },
  { slug: "mariage-coutumier-en-stories", name: "Mariage coutumier · Grâce & Yannick · En stories", cover: "/invitations/mariage-coutumier-en-stories/photo3.jpg", events: ["Mariage"] },
  { slug: "mariage-coutumier-enveloppe-bordeaux", name: "Mariage coutumier · Grâce & Yannick · L’enveloppe bordeaux", cover: "/invitations/mariage-coutumier-enveloppe-bordeaux/photo3.jpg", events: ["Mariage"] },
  { slug: "mariage-ndeye-malick-jardin", name: "Mariage · Ndèye & Malick · Le jardin des bougainvilliers", cover: "/invitations/mariage-ndeye-malick-jardin/video0.jpg", events: ["Mariage"] },
  { slug: "mariage-ndeye-malick-edition", name: "Mariage · Ndèye & Malick · L’édition", cover: "/invitations/mariage-ndeye-malick-edition/video0.jpg", events: ["Mariage"] },
  { slug: "mariage-ndeye-malick-pergola", name: "Mariage · Ndèye & Malick · Sous les bougainvilliers", cover: "/invitations/mariage-ndeye-malick-pergola/video1.jpg", events: ["Mariage"] },
];
BUILTIN_CUSTOM_MODELS.push(
  ...LOT_231226.map((m) => ({
    slug: m.slug,
    name: m.name,
    entry: "index.html",
    fields: [],
    content: {},
    draft_content: null,
    cover_url: m.cover,
    invitation_type: (m.kind ?? "animée") as InvitationKind,
    event_types: m.events,
    status: "published" as CustomStatus,
    updated_at: "2026-12-23T12:00:00.000Z",
    published_at: "2026-12-23T12:00:00.000Z",
  }))
);

/**
 * Modèles qui embarquent leur propre éditeur complet (mode ?studio=1) :
 * le studio du site n'affiche alors qu'une barre « Modifier en ligne · Aperçu · Sauvegarder ».
 */
export const NATIVE_STUDIO_SLUGS = [LOY_SLUG, ...LOT_031226.map((m) => m.slug), ...LOT_071226.map((m) => m.slug), ...LOT_151226.map((m) => m.slug), ...LOT_161226.map((m) => m.slug), ...LOT_231226.map((m) => m.slug)];
export const hasNativeStudio = (slug?: string | null) => !!slug && NATIVE_STUDIO_SLUGS.includes(slug);
/** Brouillon local du studio natif (à effacer une fois l'invitation achetée) */
export const nativeStudioDraftKey = (slug: string) => `evenium-${slug}-draft-v1`;

export const isCustomModelId = (id?: string | null) =>
  !!id && (
    id.startsWith(CUSTOM_PREFIX) ||
    id.startsWith("invit-loy") ||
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
