/**
 * Messages d'accompagnement pour les partages WhatsApp, SMS et Réseaux.
 * Adaptés au type d'invitation, au format (carte statique ou animée) et au contexte
 * (religieux musulman, chrétien / église, baptême / Aqiqah, mariage, anniversaire, vœux, mots doux, couple).
 * Sans mise en avant commerciale de la plateforme ni titre du modèle acheté : l'accent reste sur les hôtes et la cérémonie.
 */
import { BUILTIN_CUSTOM_MODELS, slugOfModelId } from "@/lib/customModels";
import { mockInvitationModels } from "@/data/mock/invitations";

export type AccompanimentTone =
  | "musulman"
  | "chretien"
  | "religieux"
  | "chaleureux"
  | "prestige"
  | "court"
  | "poetique";

export type InvitationFaith = "musulman" | "chretien" | "neutre";

export interface DetectedInvitationContext {
  faith: InvitationFaith;
  isStatic: boolean;
  isMarriage: boolean;
  isBaptism: boolean;
  childGender: "fille" | "garcon" | null;
  defaultTone: AccompanimentTone;
}

export interface AccompanimentParams {
  /** Modèle d'invitation (optionnel) */
  modelId?: string;
  /** Nom public du modèle (optionnel) */
  modelName?: string;
  /** Indique s'il s'agit d'une carte statique */
  isStatic?: boolean;
  /** Service ou format principal : animée, carte, voeu, mot_doux, couple */
  serviceType?: string;
  /** Type d'événement : Mariage, Anniversaire, Baptême, Gala, etc. */
  eventType?: string;
  /** Nom de l'événement ou de l'invitation (ex: "Mariage d'Aïcha & Ibrahima") */
  eventName?: string;
  /** Prénom ou nom de l'invité destinataire (optionnel) */
  guestName?: string;
  /** Date formatée (optionnel) */
  dateFormatted?: string;
  /** Heure (optionnel) */
  time?: string;
  /** Lieu (optionnel) */
  location?: string;
  /** Lien de l'invitation (optionnel, si omis un texte introductif est généré) */
  link?: string;
  /** Ton souhaité (si omis, sélectionné automatiquement selon le contexte du modèle) */
  tone?: AccompanimentTone;
  /** Raccourcis booléens */
  isVoeu?: boolean;
  isMotDoux?: boolean;
  isCouple?: boolean;
}

export interface AccompanimentSuggestion {
  id: string;
  label: string;
  icon: string;
  tone: AccompanimentTone;
  text: string;
}

const MUSLIM_MODEL_SLUGS = new Set([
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

const CHRISTIAN_MODEL_SLUGS = new Set([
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

function fold(s?: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

const KNOWN_MODEL_NAMES_FOLDED: string[] = [
  ...mockInvitationModels.map((m) => fold(m.name)),
  ...BUILTIN_CUSTOM_MODELS.map((m) => fold(m.name)),
  // Anciens titres / noms de modèles du catalogue
  "bouquet de roses",
  "grand hotel",
  "l'entree royale",
  "entree royale",
  "nuit des lanternes",
  "eclat d'or",
  "votre pass vip",
  "portes sur l'ocean",
  "love in the air",
  "petite lune",
  "velours bordeaux",
  "sceau d'or",
  "sceau d'or imperial",
  "ivoire couture",
  "rose poudree & or imperial",
  "anniversaire bordeaux & or",
  "lin & or",
  "la porte doree",
  "blanc & or",
  "bleu nuit & or",
  "creme & or",
  "les alliances rose dore",
  "les alliances d'or",
  "le pass blanc et beige",
  "la rose rouge",
  "l'eau et la lumiere",
  "le berceau de lune",
  "la cle du palace",
  "le medaillon",
  "une soiree avec toi",
  "au coin du feu",
  "le brunch signature",
  "rendez-vous surprise",
  "un message pour toi",
  "lumiere de nour",
  "ngente dore",
  "noir & or",
  "nounours bleu",
  "nounours rose",
  "une goutte de lumiere",
  "le pass",
  "le programme",
].filter((x) => x.length >= 4);

const GENERIC_PLACEHOLDER_NAMES = new Set([
  "",
  "mon evenement",
  "notre evenement",
  "notre ceremonie",
  "evenement",
  "invitation",
  "carte",
  "mariage",
  "bapteme",
  "anniversaire",
  "voeu",
  "voeux",
  "mot doux",
  "mots doux",
  "couple",
]);

/** Résout le nom catalogue d'un modèle à partir de son identifiant (pour ne jamais l'injecter dans un message). */
export function resolveCatalogModelName(modelId?: string): string | undefined {
  if (!modelId) return undefined;
  const mock = mockInvitationModels.find((m) => m.id === modelId);
  if (mock) return mock.name;
  const slug = slugOfModelId(modelId);
  const custom = BUILTIN_CUSTOM_MODELS.find((m) => m.slug === slug);
  if (custom) return custom.name;
  return undefined;
}

/**
 * Nettoie `eventName` afin que le titre du modèle acheté ne figure JAMAIS dans un message d'accompagnement.
 * Retourne "" si le texte fourni correspond au nom/slug d'un modèle du catalogue ou à un libellé générique.
 */
export function sanitizeEventNameForMessage(
  eventName?: string,
  modelName?: string,
  modelId?: string,
): string {
  const raw = (eventName || "").trim();
  if (!raw) return "";

  const folded = fold(raw);
  if (GENERIC_PLACEHOLDER_NAMES.has(folded)) return "";

  // Modèles avec préfixe catalogue explicite (« Carte · ... », « Mariage · ... », « Baptême · ... », etc.)
  if (/^(carte|invitation royale|rendez-vous|v[oœ]ux|mot doux|evjf|mariage vip|mariage musulman|mariage chr[eé]tien|bapt[eê]me)\s*·/i.test(raw)) {
    return "";
  }
  if (raw.includes(" · ")) {
    // Ex: "Mariage · Bouquet de Roses" ou "Mariage · Awa & Mustapha · Blanc & or"
    return "";
  }

  const resolvedModelName = modelName || resolveCatalogModelName(modelId);
  if (resolvedModelName) {
    const foldedModel = fold(resolvedModelName);
    if (foldedModel && (folded === foldedModel || folded.includes(foldedModel))) {
      return "";
    }
    // Vérifie aussi chaque segment significatif du nom du modèle (séparé par "·")
    const segments = foldedModel
      .split("·")
      .map((s) => s.trim())
      .filter((s) => s.length >= 5);
    if (segments.some((seg) => folded === seg || folded.endsWith(seg))) {
      return "";
    }
  }

  if (modelId) {
    const slugWords = fold(slugOfModelId(modelId).replace(/[-_]+/g, " "));
    if (slugWords.length >= 5 && (folded === slugWords || folded.includes(slugWords))) {
      return "";
    }
  }

  // Comparaison contre tous les noms de modèles connus du catalogue
  for (const known of KNOWN_MODEL_NAMES_FOLDED) {
    if (folded === known || folded.includes(known)) {
      return "";
    }
  }

  return raw;
}

/**
 * Normalise un type d'événement pour le routing des messages
 */
function normalizeEvent(evt?: string): string {
  if (!evt) return "";
  return evt.toLowerCase().trim();
}

/**
 * Détecte automatiquement le contexte religieux/culturel, le format (carte statique vs animée)
 * et le ton par défaut d'après le modèle (slug / nom) et les infos saisies (lieu, nom d'événement).
 */
export function detectInvitationContext(params: Pick<AccompanimentParams, "modelId" | "modelName" | "isStatic" | "serviceType" | "eventType" | "eventName" | "location">): DetectedInvitationContext {
  const slug = (params.modelId || "").replace(/^(custom:|invit-)/i, "").toLowerCase().trim();
  const sType = fold(params.serviceType);
  const eType = fold(params.eventType);
  const hay = fold([slug.replace(/[-_]/g, " "), params.modelName, params.eventName, params.eventType, params.location].filter(Boolean).join(" "));

  const isStatic =
    Boolean(params.isStatic) ||
    sType === "carte" ||
    sType === "statique" ||
    sType === "static" ||
    slug.startsWith("carte-");

  const isBaptism =
    eType.includes("bapt") ||
    eType.includes("aqiqah") ||
    eType.includes("ngente") ||
    slug.includes("bapteme") ||
    slug.includes("aqiqah") ||
    /\b(bapteme|aqiqah|ngente)\b/.test(hay);

  const isMarriage =
    !isBaptism &&
    (eType.includes("mariage") ||
      eType.includes("fianc") ||
      eType.includes("noce") ||
      slug.includes("mariage") ||
      /\b(mariage|nikah|noces)\b/.test(hay));

  let faith: InvitationFaith = "neutre";
  if (
    CHRISTIAN_MODEL_SLUGS.has(slug) ||
    /\b(eglise|chretien|chretienne|cathedrale|paroisse|chapelle|messe|saint joseph|notre dame|communion|pentecote|paques|noel)\b/.test(hay)
  ) {
    faith = "chretien";
  }
  if (
    MUSLIM_MODEL_SLUGS.has(slug) ||
    /\b(musulman|musulmane|muslim|mosquee|aqiqah|ngente|nikah|bismillah|islam|korite|tabaski|al amine)\b/.test(hay)
  ) {
    faith = "musulman";
  }

  let childGender: "fille" | "garcon" | null = null;
  if (/\b(fille|eva maria|princesse|nounours rose|safiya|lena|inaya)\b/.test(hay)) {
    childGender = "fille";
  } else if (/\b(garcon|fils|elian|gabriel|nounours bleu)\b/.test(hay)) {
    childGender = "garcon";
  }

  const defaultTone: AccompanimentTone =
    faith === "musulman" ? "musulman" : faith === "chretien" ? "chretien" : "chaleureux";

  return { faith, isStatic, isMarriage, isBaptism, childGender, defaultTone };
}

/**
 * Génère le message d'accompagnement adapté selon le service, le modèle, l'événement et le ton.
 */
export function generateAccompanimentMessage(params: AccompanimentParams): string {
  const {
    serviceType = "",
    eventType = "",
    guestName,
    dateFormatted,
    time,
    location,
    link,
    isVoeu = false,
    isMotDoux = false,
    isCouple = false,
  } = params;

  const ctx = detectInvitationContext(params);
  // Ne jamais afficher le titre du modèle acheté dans le message d'accompagnement
  const safeEventName = sanitizeEventNameForMessage(params.eventName, params.modelName, params.modelId);
  const eventName = safeEventName;
  const rawTone = params.tone || ctx.defaultTone;
  const tone: AccompanimentTone =
    rawTone === "religieux"
      ? (ctx.faith === "chretien" ? "chretien" : "musulman")
      : rawTone;

  const sType = serviceType.toLowerCase().trim();
  const eType = normalizeEvent(eventType);
  const linkSuffix = link ? `\n\n${link}` : "";
  const whenText = dateFormatted ? (time && time !== "À définir" ? `${dateFormatted} à ${time}` : dateFormatted) : "";
  const whereText = location && location !== "À définir" ? location : "";
  const cardNoun = ctx.isStatic ? "notre carte d'invitation" : "votre invitation";
  const cardNounShort = ctx.isStatic ? "la carte" : "votre invitation";

  const salutation = guestName ? `Bonjour ${guestName},` : "Bonjour,";
  const salutationPrestige = guestName ? `Cher(e) ${guestName},` : "Chers parents, chers amis,";

  // ========================================================================
  // 1. LES MOTS DOUX (Lettre d'amour confidentielle scellée au cachet de cire)
  // ========================================================================
  if (isMotDoux || sType === "mot_doux" || sType === "mots_doux" || eType.includes("mot doux")) {
    if (tone === "prestige") {
      return (
        `💌 *CONFIDENTIEL · UNE LETTRE RIEN QUE POUR TOI* ⚜️\n\n` +
        `Mon amour,\n\n` +
        `J'ai fait déposer des mots précieux et intimes dans une lettre d'exception scellée au cachet de cire.\n` +
        `Découvre ce que mon cœur a préparé pour toi en ouvrant ton sceau numérique :` +
        linkSuffix
      );
    }
    if (tone === "court") {
      return (
        `💌 *UN MOT DOUX POUR TOI...* ❤️\n\n` +
        `Un petit sourire pour illuminer ta journée. J'ai déposé une douce pensée secrète pour toi ici :` +
        linkSuffix
      );
    }
    if (tone === "poetique") {
      return (
        `🕊️ *QUELQUES MOTS DÉPOSÉS AU CREUX DE TON CŒUR...* ✨\n\n` +
        `Parce que chaque instant à tes côtés est un poème sans fin, ouvre cette lettre confidentielle qui t'est tendrement dédiée :` +
        linkSuffix
      );
    }
    // Chaleureux par défaut
    return (
      `💌 Mon cœur, j'ai préparé quelque chose de doux, délicat et secret rien que pour toi...\n` +
      `Brise le cachet de cire et découvre ta lettre scellée en cliquant sur ce lien :` +
      linkSuffix
    );
  }

  // ========================================================================
  // 2. ESPACE COUPLE (Invitations tête-à-tête, rendez-vous secrets, dîners)
  // ========================================================================
  if (isCouple || sType === "couple" || eType.includes("couple")) {
    if (eType.includes("dîner") || eType.includes("diner")) {
      return (
        `🕯️ *DÎNER EN TÊTE-À-TÊTE · NOTRE SOIRÉE SECRÈTE* 🥂\n\n` +
        `Ce soir, le monde extérieur s'efface pour nous deux. J'ai imaginé notre dîner romantique avec une ambiance sur-mesure.\n` +
        `Découvre notre invitation secrète et tous les détails ici :` +
        linkSuffix
      );
    }
    if (eType.includes("brunch")) {
      return (
        `🥐 *PAUSE DOUCEUR EN AMOUREUX · BRUNCH SIGNATURE* ☕✨\n\n` +
        `Un moment gourmand, complice et romantique rien que nous deux. Découvre l'invitation à notre tête-à-tête :` +
        linkSuffix
      );
    }
    if (eType.includes("demande")) {
      return (
        `💍 *UN INSTANT SUSPENDU DANS NOTRE HISTOIRE...* ✨🤍\n\n` +
        `Une promesse, un regard, un moment unique... Ouvre notre invitation confidentielle pour découvrir ce qui nous attend :` +
        linkSuffix
      );
    }
    if (tone === "prestige") {
      return (
        `🥂 *INVITATION SECRÈTE D'EXCEPTION · TÊTE-À-TÊTE ROMANTIQUE* ⚜️\n\n` +
        `Mon amour, j'ai réservé un moment hors du temps rien que pour nous deux.\n` +
        `Accède à notre invitation confidentielle scénarisée ici :` +
        linkSuffix
      );
    }
    if (tone === "court") {
      return (
        `🥂 *RENDEZ-VOUS SECRET !* ❤️✨\n\n` +
        `Une soirée d'exception rien que nous deux se prépare... Découvre l'invitation en un clic :` +
        linkSuffix
      );
    }
    // Chaleureux par défaut
    return (
      `🥂 Une soirée d'exception, les yeux dans les yeux, rien que nous deux...\n` +
      `J'ai imaginé notre rendez-vous magique. Découvre notre invitation secrète en cliquant sur le lien :` +
      linkSuffix
    );
  }

  // ========================================================================
  // 3. VŒUX & CÉLÉBRATIONS (Cartes interactives de félicitations et vœux)
  // ========================================================================
  if (isVoeu || sType === "voeu" || sType === "voeux") {
    // Vœux d'Anniversaire
    if (eType.includes("anniversaire")) {
      if (tone === "prestige") {
        return (
          `🎂 *VŒUX D'EXCEPTION · JUBILÉ D'OR* ⚜️\n\n` +
          `${salutationPrestige}\n\n` +
          `En ce jour mémorable qui célèbre votre nouvelle année de vie, recevez mes vœux les plus distingués de prospérité, de grâce et d'accomplissements éclatants.\n` +
          `Découvrez votre carte interactive personnalisée d'exception :` +
          linkSuffix
        );
      }
      if (tone === "court") {
        return (
          `🎂 *JOYEUX ANNIVERSAIRE !* 🎉🥳\n\n` +
          `Plein d'amour, de sourires et de merveilleuses réussites pour cette nouvelle année ! Ouvre ta carte de vœux ici :` +
          linkSuffix
        );
      }
      return (
        `🎂 *JOYEUX ANNIVERSAIRE !* ✨🎉\n\n` +
        `${salutation}\n\n` +
        `Une pensée toute particulière pour toi en ce jour précieux. Que cette nouvelle année t'apporte bonheur infini, santé et succès.\n` +
        `Découvre tes vœux d'exception personnalisés en cliquant sur le lien :` +
        linkSuffix
      );
    }

    // Vœux de Fin d'année / Nouvel an / Noël
    if (eType.includes("fin d'année") || eType.includes("noël") || eType.includes("noel") || eType.includes("nouvel an")) {
      if (tone === "prestige") {
        return (
          `⚜️ *VŒUX D'OR & LUMIÈRES DE LA NOUVELLE ANNÉE* 🥂✨\n\n` +
          `${salutationPrestige}\n\n` +
          `Au seuil de cette nouvelle année, recevez nos vœux les plus chaleureux de santé éclatante, de prospérité durable et de réussites éclatantes.\n` +
          `Découvrez notre carte de vœux d'exception en cliquant sur le lien :` +
          linkSuffix
        );
      }
      if (tone === "court") {
        return (
          `🌟 *BONNE ET HEUREUSE ANNÉE !* 🥂🎉\n\n` +
          `Que 2026 t'apporte bonheur, joie et plein de succès ! Ouvre ta carte de vœux festive ici :` +
          linkSuffix
        );
      }
      return (
        `✨ *MEILLEURS VŒUX DE NOUVELLE ANNÉE !* 🥂🌟\n\n` +
        `${salutation}\n\n` +
        `Que cette nouvelle année s'ouvre sur d'infinies opportunités, la joie au cœur et la réalisation de tes plus grands rêves.\n` +
        `Découvre ma carte de vœux animée créée spécialement pour toi :` +
        linkSuffix
      );
    }

    // Vœux de Graduation / Diplôme / Réussite
    if (eType.includes("graduation") || eType.includes("diplôme") || eType.includes("diplome") || eType.includes("réussite") || eType.includes("reussite")) {
      if (tone === "prestige") {
        return (
          `🎓 *FÉLICITATIONS OFFICIELLES D'HONNEUR · EXCELLENCE ACADÉMIQUE* ⚜️\n\n` +
          `${salutationPrestige}\n\n` +
          `C'est avec une immense fierté que nous saluons l'aboutissement brillant de vos études et ce diplôme mérité. Que ce succès ouvre la voie à une carrière éclatante.\n` +
          `Découvrez votre carte de félicitations d'exception personnalisée :` +
          linkSuffix
        );
      }
      if (tone === "court") {
        return (
          `🎓 *CHAPEAU L'ARTISTE ! FÉLICITATIONS !* 🥳🎉\n\n` +
          `Diplôme en poche ! Tellement fier(e) de ton parcours et de ta réussite. Ouvre ta carte de vœux ici :` +
          linkSuffix
        );
      }
      return (
        `🎓 *FÉLICITATIONS POUR TA GRADUATION !* 🌟🎉\n\n` +
        `${salutation}\n\n` +
        `Un parcours exemplaire, des efforts récompensés et un avenir qui s'annonce grandiose ! Bravo pour cette magnifique réussite.\n` +
        `Découvre ta carte de félicitations interactive créée spécialement pour toi :` +
        linkSuffix
      );
    }

    // Vœux de Naissance / Baby Shower
    if (eType.includes("naissance") || eType.includes("bébé") || eType.includes("bebe")) {
      return (
        `🍼 *BIENVENUE AU MONDE PETIT ANGE !* 🌸✨\n\n` +
        `${salutation}\n\n` +
        `Félicitations chaleureuses aux heureux parents pour l'arrivée de ce magnifique trésor. Plein de tendresse et de bonheur à votre famille.\n` +
        `Découvrez notre carte de vœux animée ici :` +
        linkSuffix
      );
    }

    // Vœux généraux / Félicitations
    if (tone === "prestige") {
      return (
        `⚜️ *VŒUX D'EXCEPTION & CHALEUREUSES FÉLICITATIONS* ⚜️\n\n` +
        `${salutationPrestige}\n\n` +
        `En cet événement marquant, recevez mes vœux les plus sincères et distingués de bonheur, de prospérité et d'accomplissements lumineux.\n` +
        `Découvrez votre carte interactive personnalisée d'exception :` +
        linkSuffix
      );
    }
    if (tone === "court") {
      return (
        `✨ *TOUTES MES FÉLICITATIONS !* 🎉🌟\n\n` +
        `Plein de bonheur et de belles surprises pour cette occasion spéciale ! Ouvre ta carte de vœux ici :` +
        linkSuffix
      );
    }
    return (
      `🌟 *VŒUX CHALEUREUX & CÉLÉBRATION D'EXCEPTION* ✨\n\n` +
      `${salutation}\n\n` +
      `Une pensée toute particulière pour toi en ce jour précieux. Reçois mes vœux les plus sincères de bonheur et de réussite.\n` +
      `Découvre tes vœux personnalisés en cliquant sur le lien :` +
      linkSuffix
    );
  }

  // ========================================================================
  // 4. INVITATIONS ÉVÉNEMENTIELLES SELON LE TYPE D'ÉVÉNEMENT
  // ========================================================================

  // A. Anniversaire de mariage
  if (eType === "anniversaire de mariage" || (eType.includes("anniversaire") && eType.includes("mariage"))) {
    const titleLine = eventName ? `👑 *${eventName}*\n` : "";
    const titleLineAlt = eventName ? `🕊️ *${eventName}*\n` : "";
    if (tone === "prestige") {
      return (
        `🥂 *CÉLÉBRATION DES NOCES · INVITATION OFFICIELLE D'HONNEUR* ⚜️\n\n` +
        `${salutationPrestige}\n\n` +
        `À l'occasion de la célébration de notre anniversaire de mariage :\n` +
        titleLine +
        (whenText ? `📅 *${whenText}*\n` : "") +
        (whereText ? `🏛️ *${whereText}*\n` : "") +
        `\nNous avons l'immense honneur de solliciter votre présence pour commémorer ces années d'amour et renouveler nos vœux les plus précieux.\n` +
        `Découvrez votre faire-part interactif et enregistrez votre confirmation en un clic :` +
        linkSuffix
      );
    }
    if (tone === "court") {
      return (
        `🥂 *JOYEUX ANNIVERSAIRE DE MARIAGE ! · SAVE THE DATE* ✨\n\n` +
        (eventName
          ? `Nous fêtons nos années d'amour et d'union : *${eventName}* !\n`
          : `Nous fêtons nos années d'amour et d'union !\n`) +
        (whenText ? `📅 *${whenText}*\n` : "") +
        (whereText ? `📍 *${whereText}*\n` : "") +
        `\nRetrouvez tous les détails et confirmez votre venue en 1 clic :` +
        linkSuffix
      );
    }
    return (
      `✨ *DES ANNÉES D'AMOUR QUI CONTINUENT DE S'ÉCRIRE...* 🥂💍\n\n` +
      `${salutation}\n\n` +
      `C'est le cœur rempli d'émotion et de gratitude que nous vous convions à célébrer notre anniversaire de mariage :\n` +
      titleLineAlt +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nNous avons créé une invitation interactive spécialement pour vous. Découvrez tous les détails et partagez ce grand bonheur avec nous :` +
      linkSuffix
    );
  }

  // B. Mariage, Fiançailles, Demande en mariage
  if (eType === "mariage" || eType === "fiançailles" || eType === "demande en mariage" || ctx.isMarriage) {
    const hostsSign = eventName
      ? eventName
          .replace(/^(carte\s*·\s*)?(mariage\s*(musulman|chr[eé]tien|[àa]\s*l['’][eé]glise)?\s*[·:\-]?\s*(de\s*|d['’]\s*)?)/i, "")
          .trim()
      : "";
    const datePhrase = whenText
      ? whenText.toLowerCase().startsWith("ce ") || whenText.toLowerCase().startsWith("le ")
        ? `qui aura lieu ${whenText}`
        : `qui aura lieu le ${whenText}`
      : "";
    const placePhrase = whereText ? ` à ${whereText}` : "";
    const timeAndPlace = datePhrase ? ` ${datePhrase}${placePhrase}` : placePhrase ? ` à ${whereText}` : "";

    if (tone === "musulman") {
      return (
        `Bismillah Ar-Rahman Ar-Rahim 🤍\n` +
        `As-salam Aleykoum wa rahmatoullah,\n\n` +
        `Avec la grâce d'Allah et la bénédiction de nos familles, nous avons l'immense joie de vous convier à notre mariage religieux${timeAndPlace}.\n\n` +
        `Votre présence à nos côtés ainsi que vos duas pour notre foyer seront notre plus beau cadeau. Qu'Allah vous bénisse. 🤲\n\n` +
        `Voici ${cardNoun} pour consulter les détails et confirmer votre présence :` +
        linkSuffix +
        (hostsSign ? `\n\n${hostsSign} 🤍` : "")
      );
    }
    if (tone === "chretien") {
      return (
        `Que la grâce et la paix du Seigneur vous accompagnent ✝️🤍\n\n` +
        `${salutationPrestige}\n\n` +
        `C'est avec une profonde gratitude et beaucoup de joie que nous vous invitons à la célébration de notre mariage à l'église${timeAndPlace}.\n\n` +
        `Votre présence, votre affection et vos prières pour notre union devant Dieu nous honoreront tout particulièrement.\n\n` +
        `Voici ${cardNoun} pour découvrir tous les détails et confirmer votre présence :` +
        linkSuffix +
        (hostsSign ? `\n\n${hostsSign} 🤍` : "")
      );
    }
    if (tone === "prestige") {
      return (
        `Avec la bénédiction de nos familles ⚜️\n\n` +
        `${salutationPrestige}\n\n` +
        (hostsSign
          ? `Nous avons l'honneur et la grande joie de vous convier au mariage de *${hostsSign}*${timeAndPlace}.\n\n`
          : `Nous avons l'honneur et la grande joie de vous convier à notre mariage${timeAndPlace}.\n\n`) +
        `Nous serions très heureux de partager ce moment précieux entourés de ceux qui nous sont chers.\n\n` +
        `Consultez ${cardNoun} et confirmez votre présence ici :` +
        linkSuffix +
        (hostsSign ? `\n\n${hostsSign}` : "")
      );
    }
    if (tone === "court") {
      return (
        `Nous nous disons oui ! 💍✨\n\n` +
        (hostsSign
          ? `Nous avons la joie de vous inviter au mariage de *${hostsSign}*${timeAndPlace}.\n\n`
          : `Nous avons la joie de vous inviter à notre mariage${timeAndPlace}.\n\n`) +
        `Retrouvez ${cardNounShort} et confirmez votre présence ici :` +
        linkSuffix
      );
    }
    return (
      `${salutation}\n\n` +
      `C'est avec une immense joie et beaucoup d'émotion que nous vous convions à célébrer notre mariage${timeAndPlace}.\n\n` +
      `Votre présence à nos côtés pour partager ce beau moment sera pour nous le plus précieux des cadeaux. 🤍\n\n` +
      `Voici ${cardNoun} pour découvrir les détails et nous confirmer votre présence :` +
      linkSuffix +
      (hostsSign ? `\n\n${hostsSign} 💍` : "")
    );
  }

  // C. Anniversaire
  if (eType === "anniversaire") {
    if (tone === "prestige") {
      return (
        `⚜️ *RÉCEPTION PRIVÉE · JUBILÉ D'EXCEPTION* 🥂\n\n` +
        `${salutationPrestige}\n\n` +
        (eventName
          ? `À l'occasion d'une célébration marquante et privilégiée, vous êtes convié(e) d'honneur à la réception donnée pour :\n✨ *${eventName}*\n`
          : `À l'occasion de cette célébration d'anniversaire, vous êtes convié(e) d'honneur à notre réception :\n`) +
        (whenText ? `📅 *${whenText}*\n` : "") +
        (whereText ? `🏛️ *${whereText}*\n` : "") +
        `\nConsultez ${cardNoun} et confirmez votre présence ici :` +
        linkSuffix
      );
    }
    if (tone === "court") {
      return (
        `⚡ *IT'S PARTY TIME !* 🎂🥳\n\n` +
        (eventName
          ? `C'est officiel : on se retrouve tous pour fêter *${eventName}* !\n`
          : `C'est officiel : on se retrouve tous pour fêter cet anniversaire !\n`) +
        (whenText ? `📅 *${whenText}*\n` : "") +
        (whereText ? `📍 *${whereText}*\n` : "") +
        `\nVotre invitation et la confirmation de présence sont juste ici :` +
        linkSuffix
      );
    }
    return (
      `🎂 *UNE NOUVELLE BOUGIE, UNE FÊTE INOUBLIABLE !* ✨\n\n` +
      `${salutation}\n\n` +
      (eventName
        ? `Parce que les plus beaux moments ne valent que s'ils sont partagés avec les personnes chères, je vous invite chaleureusement à célébrer :\n🎉 *${eventName}*\n`
        : `Parce que les plus beaux moments ne valent que s'ils sont partagés avec les personnes chères, je vous invite chaleureusement à célébrer cet anniversaire :\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nOuvrez ${cardNoun} pour découvrir tous les détails et confirmer votre présence :` +
      linkSuffix
    );
  }

  // D. Baptême, Aqiqah, Ngénte, Baby shower
  if (eType === "baptême" || eType === "bapteme" || eType === "baby shower" || ctx.isBaptism) {
    const childPhrase =
      ctx.childGender === "fille"
        ? "notre fille"
        : ctx.childGender === "garcon"
          ? "notre fils"
          : "notre enfant";
    const datePhrase = whenText ? ` le ${whenText}` : "";
    const placePhrase = whereText ? ` à ${whereText}` : "";
    const timeAndPlace = `${datePhrase}${placePhrase}`;

    if (tone === "musulman") {
      return (
        `Bismillah Ar-Rahman Ar-Rahim 🌙🤍\n` +
        `As-salam Aleykoum wa rahmatoullah,\n\n` +
        `Alhamdulillah, Allah nous a comblés d'une immense bénédiction. C'est avec une grande joie que nous vous convions au baptême (Aqiqah) de ${childPhrase}${timeAndPlace}.\n\n` +
        `Votre présence ainsi que vos duas pour ${childPhrase} nous feront immensément plaisir. Barakallahou fik. 🤲\n\n` +
        `Voici ${cardNoun} pour consulter les détails et confirmer votre présence :` +
        linkSuffix
      );
    }
    if (tone === "chretien") {
      return (
        `Dans la joie et l'action de grâce 🕊️✝️\n\n` +
        `${salutationPrestige}\n\n` +
        `C'est avec beaucoup d'émotion que nous avons le bonheur de vous inviter au baptême de ${childPhrase}${timeAndPlace}.\n\n` +
        `Nous serions très heureux de vous compter parmi nous pour entourer ${childPhrase} de votre amour et de vos prières en ce jour béni.\n\n` +
        `Voici ${cardNoun} pour consulter tous les détails et confirmer votre présence :` +
        linkSuffix
      );
    }
    if (tone === "prestige") {
      return (
        `Avec la bénédiction de nos familles 🕊️\n\n` +
        `${salutationPrestige}\n\n` +
        `La famille a l'honneur et la joie de vous convier au baptême de ${childPhrase}${timeAndPlace}.\n\n` +
        `Veuillez consulter ${cardNoun} et nous confirmer votre présence en toute simplicité :` +
        linkSuffix
      );
    }
    if (tone === "court") {
      return (
        `Célébration en famille 🕊️✨\n\n` +
        `Nous avons la joie de vous inviter au baptême de ${childPhrase}${timeAndPlace}.\n\n` +
        `Retrouvez ${cardNounShort} et confirmez votre présence ici :` +
        linkSuffix
      );
    }
    return (
      `${salutation}\n\n` +
      `Une nouvelle étoile illumine nos vies. C'est avec une tendresse infinie que nous vous invitons au baptême de ${childPhrase}${timeAndPlace}.\n\n` +
      `Voici ${cardNoun} pour découvrir tous les détails et confirmer votre venue :` +
      linkSuffix
    );
  }

  // E. Gala
  if (eType === "gala") {
    return (
      `⚜️ *SOIRÉE DE PRESTIGE & GALA D'HONNEUR* 🥂✨\n\n` +
      `${salutationPrestige}\n\n` +
      `Nous avons le privilège exclusif de solliciter votre présence distinguée lors de notre soirée de gala` +
      (eventName ? ` :\n🌟 *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `🏛️ *${whereText}*\n` : "") +
      `\nConsultez ${cardNoun} et confirmez votre présence ici :` +
      linkSuffix
    );
  }

  // F. Conférence, Séminaire
  if (eType === "conférence" || eType === "conference") {
    return (
      `🎤 *INVITATION OFFICIELLE PROTOCOLAIRE* 🏛️\n\n` +
      `Madame, Monsieur,\n\n` +
      `Nous avons l'honneur de vous convier à notre conférence` +
      (eventName ? ` :\n🌟 *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nVeuillez consulter le programme officiel et enregistrer votre accréditation via ce lien :` +
      linkSuffix
    );
  }

  // G. Fêtes religieuses chrétiennes (Noël, Pâques, Pentecôte, Communion)
  if (eType === "noël" || eType === "noel") {
    return (
      `🎄 *MAGIE DE NOËL & MOMENT DE PARTAGE* ✨🎁\n\n` +
      `${salutation}\n\n` +
      `La féerie de Noël se vit ensemble ! C'est avec une grande joie que nous vous invitons à célébrer Noël` +
      (eventName ? ` :\n🌟 *${eventName}*\n` : ` à nos côtés.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez ${cardNoun} et confirmez votre présence ici :` +
      linkSuffix
    );
  }
  if (eType === "pâques" || eType === "paques") {
    return (
      `🐣 *FÊTE DE PÂQUES · JOIE & ESPÉRANCE* 🌸✨\n\n` +
      `${salutation}\n\n` +
      `Dans la joie du renouveau et du partage, nous vous convions chaleureusement à notre fête de Pâques` +
      (eventName ? ` :\n🕊️ *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez ${cardNoun} et confirmez votre présence :` +
      linkSuffix
    );
  }
  if (eType === "pentecôte" || eType === "pentecote" || eType === "communion") {
    return (
      `🕊️ *CÉLÉBRATION SACRÉE & FERVEUR COMMUNE* ⚜️\n\n` +
      `${salutationPrestige}\n\n` +
      `C'est dans la paix, la foi et l'allégresse que nous vous convions à cette sainte célébration` +
      (eventName ? ` :\n✨ *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `⛪ *${whereText}*\n` : "") +
      `\nDécouvrez ${cardNoun} et partagez cette bénédiction à nos côtés :` +
      linkSuffix
    );
  }

  // H. Célébrations traditionnelles & amicales (Henné time, Yendou, EVJF, Picnic)
  if (eType.includes("henné") || eType.includes("henne")) {
    return (
      `🌿 *HENNE TIME · BEAUTÉ DES TRADITIONS & COMPLICITÉ* 🌸✨\n\n` +
      `${salutation}\n\n` +
      `Entre rires, chants et douceur des traditions, nous vous invitons à partager notre cérémonie de Henné` +
      (eventName ? ` :\n💐 *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez ${cardNoun} en un clic :` +
      linkSuffix
    );
  }
  if (eType.includes("yendou")) {
    return (
      `🪘 *YENDOU TRADITIONNEL · ÉLÉGANCE & CONVIVIALITÉ* 🌺\n\n` +
      `${salutation}\n\n` +
      `L'art de recevoir et de célébrer ensemble dans la pure tradition ! Vous êtes cordialement convié(e) à notre Yendou` +
      (eventName ? ` :\n✨ *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nOuvrez ${cardNoun} pour découvrir le programme et confirmer votre présence :` +
      linkSuffix
    );
  }
  if (eType.includes("jeune fille") || eType.includes("evjf")) {
    return (
      `👑 *ENTERREMENT DE VIE DE JEUNE FILLE · TOP SECRET & FUN* 🥂🥳\n\n` +
      (eventName
        ? `Alerte générale ! On prépare un EVJF inoubliable pour :\n✨ *${eventName}* !\n`
        : `Alerte générale ! On prépare un EVJF inoubliable !\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez le programme, les surprises et confirmez vite votre place sur ce lien :` +
      linkSuffix
    );
  }
  if (eType.includes("picnic") || eType.includes("pique-nique")) {
    return (
      `🧺 *PICNIC CHIC · NATURE & MOMENT PARTAGÉ* ☀️🌿\n\n` +
      `${salutation}\n\n` +
      `Un rayon de soleil, de la bonne humeur et de délicieuses saveurs en plein air` +
      (eventName ? ` pour fêter :\n🍃 *${eventName}*\n` : ` !\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez tous les détails et confirmez votre venue en 1 clic :` +
      linkSuffix
    );
  }

  // I. Graduation / Remise de diplôme / Soutenance
  if (eType.includes("graduation") || eType.includes("diplôme") || eType.includes("diplome") || eType.includes("soutenance")) {
    if (tone === "prestige") {
      return (
        `🎓 *CÉRÉMONIE OFFICIELLE DE GRADUATION & REMISE DE DIPLÔME* ⚜️\n\n` +
        `${salutationPrestige}\n\n` +
        `Nous avons l'honneur et la fierté de solliciter votre présence lors de notre cérémonie de remise de diplôme` +
        (eventName ? ` :\n🌟 *${eventName}*\n` : `.\n`) +
        (whenText ? `📅 *${whenText}*\n` : "") +
        (whereText ? `🏛️ *${whereText}*\n` : "") +
        `\nAccédez à ${cardNoun} et confirmez votre présence en ligne :` +
        linkSuffix
      );
    }
    if (tone === "court") {
      return (
        `🎓 *DIPLÔME EN VUE ! · VENEZ FÊTER ÇA !* 🎉🥂\n\n` +
        (eventName
          ? `C'est le grand jour ! Rejoignez-nous pour célébrer *${eventName}* :\n`
          : `C'est le grand jour ! Rejoignez-nous pour fêter cette belle réussite :\n`) +
        (whenText ? `📅 *${whenText}*\n` : "") +
        (whereText ? `📍 *${whereText}*\n` : "") +
        `\nRetrouvez ${cardNounShort} et confirmez en 1 clic :` +
        linkSuffix
      );
    }
    return (
      `🎓 *UNE GRANDE RÉUSSITE À CÉLÉBRER ENSEMBLE !* 🌟🥂\n\n` +
      `${salutation}\n\n` +
      `Des années d'efforts couronnées de succès ! Nous serions comblés de vous avoir parmi nous pour cette fête de graduation` +
      (eventName ? ` :\n✨ *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez ${cardNoun} et partagez ce grand bonheur avec nous :` +
      linkSuffix
    );
  }

  // J. Soirée, Réception, Dîner, Brunch
  if (eType.includes("soirée") || eType.includes("soiree")) {
    return (
      `🌙 *SOIRÉE D'EXCEPTION · AMBIANCE & ÉVASION* ✨\n\n` +
      `${salutation}\n\n` +
      `Une belle soirée se prépare... Nous avons le plaisir de vous inviter` +
      (eventName ? ` à :\n🥂 *${eventName}*\n` : ` à notre soirée.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez ${cardNoun} et confirmez votre présence en 1 clic :` +
      linkSuffix
    );
  }
  if (eType.includes("réception") || eType.includes("reception")) {
    return (
      `🍾 *RÉCEPTION PRIVÉE · ART DE RECEVOIR* 🥂\n\n` +
      `${salutationPrestige}\n\n` +
      `Nous serions particulièrement honorés de vous compter parmi nos invités à notre réception` +
      (eventName ? ` :\n🌟 *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `🏛️ *${whereText}*\n` : "") +
      `\nVeuillez consulter ${cardNoun} et confirmer votre venue :` +
      linkSuffix
    );
  }
  if (eType.includes("dîner") || eType.includes("diner")) {
    return (
      `🍽️ *DÎNER SIGNATURE · GASTRONOMIE & PARTAGE* ✨\n\n` +
      `${salutation}\n\n` +
      `Pour un moment convivial autour d'une belle table, vous êtes cordialement convié(e) à notre dîner` +
      (eventName ? ` :\n✨ *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez tous les détails et validez votre confirmation en ligne :` +
      linkSuffix
    );
  }
  if (eType.includes("brunch")) {
    return (
      `🥐 *BRUNCH FESTIF · DOUCEUR & CONVIVIALITÉ* ☕✨\n\n` +
      `${salutation}\n\n` +
      `Un délicieux instant de partage et de gourmandise nous attend ! Rejoignez-nous pour notre brunch` +
      (eventName ? ` :\n🌸 *${eventName}*\n` : `.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez ${cardNoun} et confirmez votre venue :` +
      linkSuffix
    );
  }

  // K. Fêtes de fin d'année
  if (eType.includes("fêtes de fin d'année") || eType.includes("fetes de fin d'annee")) {
    return (
      `✨ *FÊTES DE FIN D'ANNÉE · CÉLÉBRATION D'EXCEPTION* 🥂🍾\n\n` +
      `${salutation}\n\n` +
      `Pour clôturer cette belle année sous le signe du partage et de la convivialité, rejoignez-nous` +
      (eventName ? ` pour :\n🌟 *${eventName}*\n` : ` pour notre célébration de fin d'année.\n`) +
      (whenText ? `📅 *${whenText}*\n` : "") +
      (whereText ? `📍 *${whereText}*\n` : "") +
      `\nDécouvrez ${cardNoun} et confirmez votre présence :` +
      linkSuffix
    );
  }

  // Par défaut : Message élégant et naturel (sans jamais mentionner le titre du modèle acheté)
  const targetLabel = eventName ? `*${eventName}*` : "notre événement";
  if (tone === "prestige") {
    return (
      `${salutationPrestige}\n\n` +
      `Nous avons l'honneur de vous convier à ${targetLabel}` +
      (whenText ? ` le ${whenText}` : "") +
      (whereText ? ` à ${whereText}` : "") +
      `.\n\nVoici ${cardNoun} pour consulter les détails et confirmer votre présence :` +
      linkSuffix
    );
  }
  if (tone === "court") {
    return (
      `Bonjour ! Vous êtes invité(e) à ${targetLabel}` +
      (whenText ? ` le ${whenText}` : "") +
      (whereText ? ` à ${whereText}` : "") +
      `.\n\nRetrouvez ${cardNounShort} et confirmez votre présence ici :` +
      linkSuffix
    );
  }

  return (
    `${salutation}\n\n` +
    `Nous avons la grande joie de vous inviter à ${targetLabel}` +
    (whenText ? ` le ${whenText}` : "") +
    (whereText ? ` à ${whereText}` : "") +
    `.\n\nVoici ${cardNoun} pour découvrir tous les détails et confirmer votre présence :` +
    linkSuffix
  );
}

/**
 * Fournit 3 suggestions de messages d'accompagnement contextuelles (Prestige, Chaleureux, Court/Poétique)
 * adaptées sur-mesure au service (invitation, vœux, mots doux, couple) et à l'événement en cours d'édition.
 */
export function getAccompanimentSuggestions(params: AccompanimentParams): AccompanimentSuggestion[] {
  const sType = (params.serviceType || "").toLowerCase().trim();
  const eType = normalizeEvent(params.eventType);
  const isMotDoux = params.isMotDoux || sType === "mot_doux" || sType === "mots_doux";
  const isCouple = params.isCouple || sType === "couple";
  const isVoeu = params.isVoeu || sType === "voeu" || sType === "voeux";

  if (isMotDoux) {
    return [
      {
        id: "prestige",
        label: "Lettre Scellée d'Or",
        icon: "💌",
        tone: "prestige",
        text: generateAccompanimentMessage({ ...params, isMotDoux: true, tone: "prestige" }),
      },
      {
        id: "chaleureux",
        label: "Mot Doux Romantique",
        icon: "❤️",
        tone: "chaleureux",
        text: generateAccompanimentMessage({ ...params, isMotDoux: true, tone: "chaleureux" }),
      },
      {
        id: "poetique",
        label: "Poétique & Tendre",
        icon: "🕊️",
        tone: "poetique",
        text: generateAccompanimentMessage({ ...params, isMotDoux: true, tone: "poetique" }),
      },
    ];
  }

  if (isCouple) {
    return [
      {
        id: "prestige",
        label: "Tête-à-tête d'Exception",
        icon: "⚜️",
        tone: "prestige",
        text: generateAccompanimentMessage({ ...params, isCouple: true, tone: "prestige" }),
      },
      {
        id: "chaleureux",
        label: "Rendez-vous Romantique",
        icon: "🥂",
        tone: "chaleureux",
        text: generateAccompanimentMessage({ ...params, isCouple: true, tone: "chaleureux" }),
      },
      {
        id: "court",
        label: "Invitation Secrète Express",
        icon: "🕯️",
        tone: "court",
        text: generateAccompanimentMessage({ ...params, isCouple: true, tone: "court" }),
      },
    ];
  }

  if (isVoeu) {
    return [
      {
        id: "prestige",
        label: "Vœux d'Or & Célébration",
        icon: "⚜️",
        tone: "prestige",
        text: generateAccompanimentMessage({ ...params, isVoeu: true, tone: "prestige" }),
      },
      {
        id: "chaleureux",
        label: "Vœux Chaleureux & Sincères",
        icon: "🎂",
        tone: "chaleureux",
        text: generateAccompanimentMessage({ ...params, isVoeu: true, tone: "chaleureux" }),
      },
      {
        id: "court",
        label: "Vœux Courts & Pétillants",
        icon: "🎉",
        tone: "court",
        text: generateAccompanimentMessage({ ...params, isVoeu: true, tone: "court" }),
      },
    ];
  }

  // Par défaut : Invitations événementielles (contextes religieux musulman / chrétien / baptême / mariage)
  const ctx = detectInvitationContext(params);

  if (ctx.isBaptism) {
    const first =
      ctx.faith === "chretien"
        ? [
            { id: "chretien", label: "Baptême chrétien (Église)", icon: "✝️", tone: "chretien" as const, text: generateAccompanimentMessage({ ...params, tone: "chretien" }) },
            { id: "musulman", label: "Baptême musulman (Aqiqah)", icon: "🌙", tone: "musulman" as const, text: generateAccompanimentMessage({ ...params, tone: "musulman" }) },
          ]
        : [
            { id: "musulman", label: "Baptême musulman (Aqiqah)", icon: "🌙", tone: "musulman" as const, text: generateAccompanimentMessage({ ...params, tone: "musulman" }) },
            { id: "chretien", label: "Baptême chrétien (Église)", icon: "✝️", tone: "chretien" as const, text: generateAccompanimentMessage({ ...params, tone: "chretien" }) },
          ];
    return [
      ...first,
      { id: "chaleureux", label: "Chaleureux & Familial", icon: "🕊️", tone: "chaleureux" as const, text: generateAccompanimentMessage({ ...params, tone: "chaleureux" }) },
      { id: "court", label: "Court & Direct", icon: "✨", tone: "court" as const, text: generateAccompanimentMessage({ ...params, tone: "court" }) },
    ];
  }

  if (ctx.isMarriage || eType === "mariage" || eType.includes("mariage") || eType.includes("noce")) {
    const first =
      ctx.faith === "chretien"
        ? [
            { id: "chretien", label: "Mariage chrétien (Église)", icon: "✝️", tone: "chretien" as const, text: generateAccompanimentMessage({ ...params, tone: "chretien" }) },
            { id: "musulman", label: "Mariage musulman (Religieux)", icon: "🕌", tone: "musulman" as const, text: generateAccompanimentMessage({ ...params, tone: "musulman" }) },
          ]
        : [
            { id: "musulman", label: "Mariage musulman (Religieux)", icon: "🕌", tone: "musulman" as const, text: generateAccompanimentMessage({ ...params, tone: "musulman" }) },
            { id: "chretien", label: "Mariage chrétien (Église)", icon: "✝️", tone: "chretien" as const, text: generateAccompanimentMessage({ ...params, tone: "chretien" }) },
          ];
    return [
      ...first,
      { id: "chaleureux", label: "Chaleureux & Familial", icon: "🤍", tone: "chaleureux" as const, text: generateAccompanimentMessage({ ...params, tone: "chaleureux" }) },
      { id: "court", label: "Court & Direct", icon: "💍", tone: "court" as const, text: generateAccompanimentMessage({ ...params, tone: "court" }) },
    ];
  }

  return [
    {
      id: "chaleureux",
      label: "Chaleureux & Familial",
      icon: "🥂",
      tone: "chaleureux" as const,
      text: generateAccompanimentMessage({ ...params, tone: "chaleureux" }),
    },
    {
      id: "prestige",
      label: "Solennel & Distingué",
      icon: "⚜️",
      tone: "prestige" as const,
      text: generateAccompanimentMessage({ ...params, tone: "prestige" }),
    },
    {
      id: "court",
      label: "Court & Direct",
      icon: "✨",
      tone: "court" as const,
      text: generateAccompanimentMessage({ ...params, tone: "court" }),
    },
  ];
}
