/**
 * Recherche de modèles tolérante : sans accents ni majuscules (« bapteme » trouve « Baptême »),
 * « oe » = « œ », plusieurs mots possibles (« mariage royal ») — chaque mot doit apparaître quelque part.
 */
export function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Mots-clés implicites selon le format, pour qu'on trouve aussi « video », « carte », « voeux »… */
const KIND_WORDS: Record<string, string> = {
  "animée": "video animee animation musique invitation",
  animee: "video animee animation musique invitation",
  carte: "carte statique invitation",
  statique: "carte statique invitation",
  voeu: "voeux voeu carte souhait",
  mot_doux: "mot doux mots doux amour message",
  couple: "couple rendez vous amour",
};

export function modelMatchesQuery(
  query: string,
  model: { name?: string; category?: string; description?: string; subtitle?: string; events?: string[]; kind?: string; type?: string }
): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const hay = normalizeSearch(
    [
      model.name,
      model.category,
      model.description,
      model.subtitle,
      ...(model.events || []),
      KIND_WORDS[model.kind || model.type || ""] || "",
    ]
      .filter(Boolean)
      .join(" ")
  );
  return q.split(" ").every((w) => hay.includes(w));
}
