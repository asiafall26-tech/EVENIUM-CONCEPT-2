/**
 * Nommage des modèles d'invitation : propositions de noms courts et esthétiques, et contrôle des noms.
 * - Propositions écrites à la main pour chaque modèle existant (clé : slug du modèle importé ou id du modèle du site)
 * - Pour un modèle inconnu (nouvel import) : propositions générées à partir de son nom, de son slug et de son événement
 * Forme d'un nom : le type d'invitation en tête, puis un nom court → « Mariage · La Porte Dorée »
 * (type : Mariage, Baptême, Anniversaire, EVJF, Vœux, Mot doux, Rendez-vous).
 * Règles : 34 caractères au plus, pas de prénoms de démo, pas de « V1 / V2 ».
 */
import type { InvitationKind } from "@/lib/modelDefaults";

export const NAME_MAX = 34;
const SEP = " · ";

/*
 * Propositions écrites à la main : la partie descriptive du nom (le type d'invitation est ajouté devant).
 * Chaque nom décrit ce que l'invité voit vraiment dans le modèle (décor, scène d'ouverture, objet phare).
 */
const CURATED: Record<string, string[]> = {
  // ── Modèles du site (React)
  "invit-7": ["Velours Bordeaux", "Rideau de Velours", "Velours & Or", "Grenat Royal"],
  "invit-8": ["Le Sceau d'Or", "Lettre Scellée", "Cachet de Cire", "Sceau Impérial"],
  "invit-9": ["Ivoire Couture", "Dentelle Ivoire", "Haute Couture", "Satin & Perles"],
  "invit-10": ["Rose Poudrée", "Pétales d'Or", "Rose & Or", "Poudre de Rose"],
  "invit-11": ["Bordeaux & Or", "Soirée de Gala", "Bulles de Champagne", "Grand Cru"],

  // ── Mariages animés
  "mariage-awa-mustapha": ["Les Portes d'Or", "L'Entrée Royale", "Derrière la Porte", "Seuil Doré"],
  "mariage-awa-mustapha-epure": ["Blanc Sacré", "Pureté d'Or", "Épure Blanche", "Lumière de Soie"],
  "mariage-awa-mustapha-programme": ["Sous le Minaret", "Nuit des Lanternes", "Journée Bénie", "Le Fil du Jour"],
  "mariage-aida-moustapha": ["De la Mosquée au Yacht", "Voile & Grand Large", "Nikah en Mer", "Mosquée & Yacht"],
  "invitation-royale-aicha-moussa": ["Le Parchemin Royal", "Trois Jours Royaux", "Henné & Couronne", "Rouleau d'Or"],
  "mariage-rose-fatou-ibrahima": ["Portes sur l'Océan", "Roses & Océan", "Coucher de Soleil", "Les Portes de la Mer"],
  "mariage-le-pass": ["Le Pass Azur", "Embarquement Bonheur", "Pass pour la Plage", "Escale à Deux"],
  "mariage-pass-blanc-beige": ["Pass Lin & Sable", "Votre Pass VIP", "Pass Blanc Sable", "Pass Champêtre"],
  "mariage-chretien-alliances": ["Alliances à l'Autel", "Deux Anneaux, Un Oui", "Le Oui Rosé", "Sous la Voûte"],
  "mariage-musulman-alliances-or": ["Alliances d'Or", "L'Or du Nikah", "Nikah des Anneaux", "Écrin d'Or"],
  "mariage-mariama-ousmane-alliances": ["Nikah Rose Gold", "Anneaux Rose Gold", "Promesse Rosée", "Écrin Rosé"],
  "mariage-ines-david-rose-rouge": ["La Rose Rouge", "De l'Autel à la Mer", "Rose & Vagues", "Rouge Passion"],
  "mariage-dieynaba-lamine-palace": ["La Clé du Palace", "Tapis Rouge", "Suite Royale", "Nuit au Palace"],
  "mariage-vip-ines-malick": ["Palais de Marbre", "Portes du Palais", "Marbre & Or", "Prestige VIP"],
  loy: ["Lin & Or", "Chapelle Lumière", "Cantique d'Amour", "Faire-part de Lin"],
  "mariage-ariane-joel": ["Ruban de Soie", "Sceau de Dentelle", "Cachet Ivoire", "Dentelle & Cire"],

  // ── Baptêmes animés
  "bapteme-lumiere-de-nour": ["Lumière de Nour", "Premier Éclat", "Aube Dorée", "Petite Lueur"],
  "bapteme-gabriel": ["Château de Nuages", "Royaume Céleste", "Berceau Royal", "Petit Roi du Ciel"],
  "bapteme-goutte-de-lumiere": ["Goutte de Lumière", "Ciel Béni", "Pluie de Grâce", "Goutte Céleste"],
  "bapteme-noir-or": ["L'Écrin Noir", "Onyx & Or", "Petit Trésor", "Bijou de Nuit"],
  "bapteme-nounours-bleu": ["Ourson Bleu", "Câlin d'Ourson", "Doudou Bleu", "Petit Garçon Ourson"],
  "bapteme-nounours-rose": ["Ourson Rose", "Câlin Rose", "Doudou Rose", "Petite Fille Ourson"],
  "bapteme-ngente-dore": ["Ngénte Doré", "Petit Miracle", "Couronne d'Or", "Prince d'Or"],
  "bapteme-faire-part": ["Un Secret Bien Gardé", "Tout Petit, Immense", "Petite Princesse", "Maison Ouverte"],
  "bapteme-eau-lumiere": ["L'Eau & la Lumière", "Source Bénie", "Eau Vive", "Colombe & Eau Pure"],
  "bapteme-berceau-de-lune": ["Berceau de Lune", "Sous les Étoiles", "Nuit Étoilée", "Clair de Lune"],

  // ── Rendez-vous en couple
  "rdv-rendez-vous-surprise": ["Pique-nique Surprise", "Devine Où", "Le Secret", "Surprise Fleurie"],
  "rdv-brunch-signature": ["Brunch au Soleil", "Pieds dans l'Eau", "Festin Doré", "Brunch Signature"],
  "rdv-message-pour-toi": ["Un Message pour Toi", "Du Bouquet au Dîner", "Journée à Deux", "Fil Rouge Amoureux"],
  "rdv-soiree-avec-toi": ["Une Soirée avec Toi", "Dîner aux Bougies", "Je t'Emmène", "Tête-à-tête Doré"],
  "rdv-medaillon-yasmine-karim": ["Le Médaillon", "Cœur en Médaillon", "Nos Chemins", "Souvenir d'Or"],

  // ── Mots doux
  "mot-doux-coumba": ["Écoute mon Cœur", "Je t'Aime…", "Bouquet d'Amour", "Cœur Battant"],
  "mot-doux-coin-du-feu": ["Au Coin du Feu", "Boule à Neige", "Écoute le Feu", "Braises d'Amour"],

  // ── Vœux et célébrations
  "voeux-anniversaire-princesse": ["Ma Princesse", "Couronne Rose", "Conte de Fées", "Petite Reine"],
  "voeux-anniv-mamadou": ["Le Cadeau Surprise", "L'Heure de la Fête", "Gâteau & Bougies", "Fais un Vœu"],
  "voeux-anniv-rokhaya": ["Lâcher de Ballons", "Ballons & Confettis", "Souffle tes Bougies", "Pétillante"],
  "voeux-bapteme-inaya": ["Petit Ourson", "Bienvenue Bébé", "Douce Naissance", "Bouquet Tendresse"],
  "voeux-mariage-adja": ["Sous le Lustre", "Pluie de Cristal", "Éclats de Cristal", "Mes Vœux aux Mariés"],
  "evjf-alice": ["Lever de Rideau", "Dernière Danse", "Rideau Rouge", "Show de la Mariée"],

  // ── Cartes statiques
  "carte-mariage-musulman-blanc-or": ["Sous les Lanternes", "Lanternes d'Or", "Bismillah Doré", "Nacre & Or"],
  "carte-mariage-musulman-bleu-nuit": ["Nuit d'Orient", "Minuit Bleu", "Palmiers & Minarets", "Saphir Doré"],
  "carte-mariage-eglise-creme": ["Vitraux & Roses", "Le Baiser", "Bouquet de Roses", "Crème Dorée"],
  "carte-mariage-eglise-classique": ["Sortie d'Église", "Bras Dessus", "Smoking Ivoire", "Grand Classique"],
  "carte-bapteme-eva-maria": ["Colombe & Lys", "Vitrail Rose", "Douce Colombe", "Cierge Rose"],
  "carte-bapteme-elian": ["Colombe Bleue", "Fonts Baptismaux", "Bleu Royal", "Lumière du Cierge"],
  "carte-aqiqah-fille": ["Aqiqah Rose", "Lanternes Roses", "Croissant Rose", "Berceau Rose"],
  "carte-aqiqah-garcon": ["Aqiqah Bleu Nuit", "Lanternes Bleues", "Croissant Bleu", "Berceau Bleu"],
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
