/**
 * Nommage des modèles d'invitation : propositions de noms courts et esthétiques, et contrôle des noms.
 * - Propositions écrites à la main pour chaque modèle existant (clé : slug du modèle importé ou id du modèle du site)
 * - Pour un modèle inconnu (nouvel import) : propositions générées à partir de son nom, de son slug et de son événement
 * Forme d'un nom : le type d'invitation en tête, puis un nom court → « Mariage · La Porte Dorée »
 * (type : Mariage, Baptême, Anniversaire, EVJF, Vœux, Mot doux, Rendez-vous).
 * Règles : 30 caractères au plus, pas de prénoms de démo, pas de « V1 / V2 ».
 */
import type { InvitationKind } from "@/lib/modelDefaults";

export const NAME_MAX = 30;
const SEP = " · ";

const CURATED: Record<string, string[]> = {
  // ── Modèles du site (React)
  "invit-7": ["Velours", "Grenat", "Pourpre Royal", "Bordeaux"],
  "invit-8": ["Sceau d'Or", "Cachet Royal", "Blason", "Impérial"],
  "invit-9": ["Ivoire", "Couture", "Dentelle", "Satin Blanc"],
  "invit-10": ["Rose Poudrée", "Poudre d'Or", "Blush", "Pétale"],
  "invit-11": ["Champagne", "Gala", "Grand Cru", "Bordeaux & Or"],

  // ── Mariages animés
  "mariage-le-pass": ["Le Pass", "Escale Marine", "Brise d'Océan", "Pass Azur"],
  "mariage-rose-fatou-ibrahima": ["Rivage", "Écume Rose", "Portes de la Mer", "Côte Dorée"],
  "mariage-awa-mustapha": ["La Porte Dorée", "Seuil d'Or", "Majesté", "Portail Royal"],
  "mariage-awa-mustapha-epure": ["Épure", "Nacre", "Lumière Pure", "Blanc Céleste"],
  "mariage-awa-mustapha-programme": ["Lanternes", "Minaret", "Croissant d'Or", "Mille et Une Nuits"],
  "mariage-chretien-alliances": ["Serment", "Alliances Rosées", "Oui Éternel", "Rose Gold"],
  "mariage-musulman-alliances-or": ["Alliances d'Or", "Nikah d'Or", "Anneaux d'Or", "Baraka"],
  "mariage-mariama-ousmane-alliances": ["Écrin Rosé", "Nikah Rosé", "Anneaux Rosés", "Douceur d'Or"],
  "mariage-pass-blanc-beige": ["Pass Sable", "Lin & Beige", "Pass Céleste", "Dune"],
  "mariage-ines-david-rose-rouge": ["La Rose Rouge", "Rubis", "Passion", "Rose Écarlate"],
  "mariage-dieynaba-lamine-palace": ["Palace", "La Clé d'Or", "Tapis Rouge", "Grand Hôtel"],
  "mariage-vip-ines-malick": ["Belle Vue", "Corniche", "Rooftop", "Ciel de Dakar"],
  loy: ["Lin & Or", "Chapelle", "Cantique", "Loy"],
  "mariage-ariane-joel": ["Cathédrale", "Vitrail", "Nef Blanche", "Ave"],
  "invitation-royale-aicha-moussa": ["Royale", "Sultane", "Palais d'Or", "Majestueuse"],
  "mariage-aida-moustapha": ["Dôme d'Or", "Nikah Royal", "Mosquée Royale", "Orient"],

  // ── Baptêmes animés
  "bapteme-lumiere-de-nour": ["Nour", "Aube", "Éclat", "Première Lueur"],
  "bapteme-gabriel": ["Couronne", "Ange Royal", "Sacre", "Petit Roi"],
  "bapteme-goutte-de-lumiere": ["Goutte de Lumière", "Rosée", "Eau Bénite", "Grâce"],
  "bapteme-noir-or": ["Noir & Or", "Écrin", "Onyx", "Nuit Dorée"],
  "bapteme-nounours-bleu": ["Nounours Bleu", "Doudou", "Câlin Bleu", "Petit Ourson"],
  "bapteme-nounours-rose": ["Nounours Rose", "Petite Ourse", "Câlin Rose", "Douceur"],
  "bapteme-ngente-dore": ["Ngénte Doré", "Prince d'Or", "Petit Prince", "Bénédiction"],
  "bapteme-faire-part": ["Princesse", "Petite Reine", "Perle", "Faire-part Doré"],
  "bapteme-eau-lumiere": ["Source", "Colombe", "Baptistère", "Eau & Lumière"],
  "bapteme-berceau-de-lune": ["Berceau de Lune", "Clair de Lune", "Étoile du Soir", "Nuit Mauve"],

  // ── Couple, rendez-vous, mots doux
  "rdv-rendez-vous-surprise": ["Surprise", "Pique-nique", "Escapade", "Secret"],
  "rdv-brunch-signature": ["Brunch", "Terrasse", "Matinée Douce", "Signature"],
  "rdv-message-pour-toi": ["Pour Toi", "Un Message", "Billet Doux", "Chandelles"],
  "rdv-soiree-avec-toi": ["Une Soirée", "Tête-à-tête", "Clair-obscur", "Rendez-vous"],
  "rdv-medaillon-yasmine-karim": ["Le Médaillon", "Pendentif", "Souvenir", "Cœur d'Or"],
  "mot-doux-coumba": ["Mot Doux", "Bouquet", "Pétales", "Tendresse"],
  "mot-doux-coin-du-feu": ["Coin du Feu", "Braises", "Cocon", "Douce Flamme"],

  // ── Vœux et célébrations
  "voeux-anniversaire-princesse": ["Ma Princesse", "Féerie", "Couronne Rose", "Conte de Fées"],
  "voeux-anniv-mamadou": ["Le Cadeau", "Gentleman", "Bougies", "L'Heure de Fête"],
  "voeux-anniv-rokhaya": ["Ballons", "Confettis", "Pétillante", "Belle Année"],
  "voeux-bapteme-inaya": ["Petit Ourson", "Bienvenue", "Premier Sourire", "Douce Naissance"],
  "voeux-mariage-adja": ["Cristal", "Lustre", "Pluie d'Étoiles", "Félicitations"],
  "evjf-alice": ["Dernière Danse", "Bride Squad", "Rideau Rouge", "Girls Night"],

  // ── Cartes statiques
  "carte-mariage-musulman-blanc-or": ["Blanc & Or", "Lanterne", "Sérénité", "Nacre d'Or"],
  "carte-mariage-musulman-bleu-nuit": ["Bleu Nuit", "Saphir", "Minuit Doré", "Nuit d'Orient"],
  "carte-mariage-eglise-creme": ["Crème & Or", "Bouquet Blanc", "Promesse", "Parvis"],
  "carte-mariage-eglise-classique": ["Classique", "Intemporel", "Cortège", "Smoking"],
  "carte-bapteme-eva-maria": ["Colombe Rose", "Lys Blanc", "Douce Grâce", "Bénie"],
  "carte-bapteme-elian": ["Colombe Bleue", "Eau Vive", "Petit Ange", "Cierge"],
  "carte-aqiqah-fille": ["Aqiqah Rose", "Lanterne Rose", "Petite Lune", "Berceau Rose"],
  "carte-aqiqah-garcon": ["Aqiqah Bleu", "Lanterne Bleue", "Croissant Bleu", "Berceau Bleu"],
};

/* Mots repérés dans le nom ou le slug d'un nouveau modèle → idées de noms */
const THEMES: [RegExp, string[]][] = [
  [/\bor\b|dore|gold/, ["Éclat d'Or", "Doré"]],
  [/rose|poudre|blush/, ["Rosé", "Pétale"]],
  [/rouge|rubis|bordeaux|grenat/, ["Rubis", "Grenat"]],
  [/bleu|azur|saphir/, ["Saphir", "Azur"]],
  [/nuit|minuit|noir/, ["Minuit", "Nuit Dorée"]],
  [/blanc|ivoire|creme|nacre|epure/, ["Nacre", "Épure"]],
  [/lune|etoile|ciel/, ["Clair de Lune", "Étoile"]],
  [/mer|plage|ocean|rivage|marin/, ["Rivage", "Brise Marine"]],
  [/porte|portail/, ["La Porte", "Seuil d'Or"]],
  [/alliance|anneau|bague/, ["Alliances", "Serment"]],
  [/palace|palais|royal|roi|reine|prince/, ["Palais", "Majesté"]],
  [/lumiere|nour|lueur|eclat/, ["Lumière", "Aube"]],
  [/fleur|bouquet|petale|jardin/, ["Bouquet", "Jardin"]],
  [/ourson|nounours|doudou/, ["Petit Ourson", "Doudou"]],
  [/ballon|confetti|fete/, ["Confettis", "Ballons"]],
  [/eglise|chapelle|chretien|vitrail/, ["Vitrail", "Chapelle"]],
  [/mosquee|musulman|muslim|nikah|aqiqah|croissant/, ["Croissant d'Or", "Lanterne"]],
  [/pass|ticket|billet/, ["Le Pass", "Billet d'Or"]],
  [/lettre|message|mot|carte/, ["Billet Doux", "Lettre"]],
  [/diner|soiree|chandelle/, ["Chandelles", "Soirée"]],
];

const BY_EVENT: Record<string, string[]> = {
  mariage: ["Serment", "Promesse", "Union", "Éternité"],
  bapteme: ["Bénédiction", "Premier Jour", "Petit Ange", "Douceur"],
  anniversaire: ["Belle Année", "Bougies", "Confettis", "Grand Jour"],
  couple: ["Tête-à-tête", "Escapade", "Tendresse", "Complicité"],
  evjf: ["Dernière Danse", "Entre Filles", "Bride Squad"],
  default: ["Signature", "Élégance", "Prestige", "Émotion"],
};

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export interface NamingSubject {
  /** slug d'un modèle importé ou id d'un modèle du site */
  key: string;
  name: string;
  kind?: InvitationKind | null;
  events?: string[] | null;
}

/**
 * Type d'invitation mis en avant au début du nom :
 * vœux, mots doux et rendez-vous gardent leur format ; sinon l'événement (Mariage, Baptême…).
 */
export function invitationTypeLabel(kind?: InvitationKind | null, events?: string[] | null): string {
  if (kind === "voeu") return "Vœux";
  if (kind === "mot_doux") return "Mot doux";
  if (kind === "couple") return "Rendez-vous";
  const ev = fold((events || [])[0] || "");
  if (/mariage/.test(ev)) return "Mariage";
  if (/bapteme|aqiqah/.test(ev)) return "Baptême";
  if (/anniv/.test(ev)) return "Anniversaire";
  if (/jeune fille|evjf/.test(ev)) return "EVJF";
  if (/couple|brunch/.test(ev)) return "Rendez-vous";
  return (events || [])[0] || "Invitation";
}

/** Nom complet : « Type · nom court » (sans répéter le type s'il y est déjà) */
export function withTypePrefix(short: string, type: string): string {
  const s = short.trim();
  if (!s) return s;
  if (fold(s).startsWith(fold(type))) return s;
  return `${type}${SEP}${s}`;
}

/** Propositions de noms pour un modèle (4 à 6), « Type · nom court », sans le nom actuel. */
export function suggestModelNames(m: NamingSubject): string[] {
  const current = fold(m.name || "");
  const type = invitationTypeLabel(m.kind, m.events);
  const out: string[] = [];
  const add = (short: string) => {
    // Le nom court ne doit pas répéter le type (« Rendez-vous · Rendez-vous »)
    if (!short.trim() || fold(short.trim()) === fold(type)) return;
    const t = withTypePrefix(short, type);
    if (t.length > NAME_MAX || fold(t) === current || out.some((x) => fold(x) === fold(t))) return;
    out.push(t);
  };
  (CURATED[m.key] || []).forEach(add);
  if (out.length < 4) {
    const hay = fold(`${m.key} ${m.name}`).replace(/[-_·]/g, " ");
    THEMES.forEach(([re, names]) => { if (re.test(hay)) names.forEach(add); });
    const ev = fold((m.events || [])[0] || "");
    const base = /mariage/.test(ev) ? "mariage" : /bapteme/.test(ev) ? "bapteme" : /anniv/.test(ev) ? "anniversaire"
      : /couple|brunch/.test(ev) || m.kind === "couple" || m.kind === "mot_doux" ? "couple" : /jeune fille|evjf/.test(ev) ? "evjf" : "default";
    BY_EVENT[base].forEach(add);
  }
  return out.slice(0, 6);
}

export interface NameIssue { level: "error" | "warn"; text: string }

/**
 * Contrôle d'un nom : vide, trop long, numéro de version, type d'invitation absent, doublon.
 * `others` : noms des autres modèles (pour les doublons) ; `type` : type attendu en tête (ex. « Mariage »).
 */
export function checkModelName(name: string, others: string[] = [], type?: string): NameIssue[] {
  const n = name.trim();
  const issues: NameIssue[] = [];
  if (!n) return [{ level: "error", text: "Le nom ne peut pas être vide." }];
  if (n.length > 60) issues.push({ level: "error", text: "60 caractères au maximum." });
  else if (n.length > NAME_MAX) issues.push({ level: "warn", text: `Un peu long : visez ${NAME_MAX} caractères au plus.` });
  if (/\bv\s?\d+\b/i.test(n)) issues.push({ level: "warn", text: "Évitez les numéros de version (V1, V2…)." });
  if (type && !fold(n).startsWith(fold(type))) issues.push({ level: "warn", text: `Mettez le type en avant : commencez par « ${type} · ».` });
  else if (type && fold(n) === fold(type)) issues.push({ level: "warn", text: `Ajoutez un nom court après le type : « ${type} · … ».` });
  if ((n.match(/·/g) || []).length >= 2) issues.push({ level: "warn", text: "Trop de parties : « Type · nom court » suffit." });
  const dup = others.find((o) => fold(o.trim()) === fold(n));
  if (dup) issues.push({ level: "error", text: `Déjà utilisé par un autre modèle (« ${dup} »).` });
  return issues;
}
