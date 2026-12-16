/**
 * Recherche de modèles tolérante : sans accents ni majuscules (« bapteme » trouve « Baptême »),
 * « oe » = « œ », plusieurs mots possibles (« mariage musulman », « carte eglise », « bapteme aqiqah »).
 * Enrichit automatiquement l'index avec le format, les mots-clés culturels/religieux et le slug du modèle.
 */
export function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Mots-clés implicites selon le format, pour qu'on trouve aussi « video », « carte », « statique », « voeux »… */
const KIND_WORDS: Record<string, string> = {
  "animée": "video animee animees animation musique invitation 14000",
  animee: "video animee animees animation musique invitation 14000",
  carte: "carte cartes statique statiques faire part invitation 2000",
  statique: "carte cartes statique statiques faire part invitation 2000",
  voeu: "voeux voeu carte souhait felicitation celebration 1500",
  mot_doux: "mot doux mots doux amour lettre message 1500",
  couple: "couple couples rendez vous rdv amour diner 5000",
};

/** Slugs dont le contenu réel / les écritures relèvent d'un contexte musulman */
const MUSLIM_SLUGS = new Set([
  "carte-mariage-musulman-blanc-or",
  "carte-mariage-musulman-bleu-nuit",
  "carte-aqiqah-fille",
  "carte-aqiqah-garcon",
  "mariage-musulman-alliances-or",
  "mariage-awa-mustapha",
  "mariage-awa-mustapha-epure",
  "mariage-awa-mustapha-programme",
  "mariage-aida-moustapha",
  "mariage-rose-fatou-ibrahima",
  "invitation-royale-aicha-moussa",
  "bapteme-ngente-dore",
  "bapteme-lumiere-de-nour",
  "bapteme-berceau-de-lune",
  "bapteme-faire-part",
]);

/** Slugs dont le contenu réel / les écritures relèvent d'un contexte chrétien / église */
const CHRISTIAN_SLUGS = new Set([
  "carte-mariage-eglise-creme",
  "carte-mariage-eglise-classique",
  "carte-bapteme-eva-maria",
  "carte-bapteme-elian",
  "mariage-chretien-alliances",
  "mariage-ariane-joel",
  "mariage-vip-ines-malick",
  "bapteme-eau-lumiere",
  "bapteme-gabriel",
]);

function contextKeywordsFor(model: { id?: string; slug?: string; name?: string; events?: string[] }): string {
  const rawSlug = (model.slug || model.id || "").replace(/^(custom:|invit-)/i, "").toLowerCase();
  const hay = normalizeSearch([rawSlug, model.name, ...(model.events || [])].filter(Boolean).join(" "));
  const extra: string[] = [];

  if (
    MUSLIM_SLUGS.has(rawSlug) ||
    /\b(musulman|muslim|mosquee|nikah|aqiqah|ngente|bismillah|islam)\b/.test(hay)
  ) {
    extra.push("musulman musulmane islam religieux mosquee bismillah nikah");
    if (/bapteme|aqiqah|ngente/.test(hay)) extra.push("aqiqah ngente bapteme musulman");
  }

  if (
    CHRISTIAN_SLUGS.has(rawSlug) ||
    /\b(chretien|chretienne|eglise|cathedrale|paroisse|croix|chapelle|autel)\b/.test(hay)
  ) {
    extra.push("chretien chretienne eglise religieux croix paroisse");
    if (/bapteme/.test(hay)) extra.push("bapteme chretien eglise");
  }

  if (/\b(fille|eva maria|princesse|nounours rose|inaya|rokhaya|safiya|lena)\b/.test(hay)) {
    extra.push("fille bebe fille");
  }
  if (/\b(garcon|fils|elian|gabriel|nounours bleu|mamadou)\b/.test(hay)) {
    extra.push("garcon fils bebe garcon");
  }

  return extra.join(" ");
}

export function modelMatchesQuery(
  query: string,
  model: {
    id?: string;
    slug?: string;
    name?: string;
    category?: string;
    description?: string;
    subtitle?: string;
    events?: string[];
    kind?: string;
    type?: string;
  }
): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const slugWords = (model.slug || model.id || "").replace(/^(custom:|invit-)/i, "").replace(/[-_]/g, " ");
  const hay = normalizeSearch(
    [
      model.name,
      slugWords,
      model.category,
      model.description,
      model.subtitle,
      ...(model.events || []),
      KIND_WORDS[model.kind || model.type || ""] || "",
      contextKeywordsFor(model),
    ]
      .filter(Boolean)
      .join(" ")
  );
  return q.split(" ").every((w) => hay.includes(w));
}
