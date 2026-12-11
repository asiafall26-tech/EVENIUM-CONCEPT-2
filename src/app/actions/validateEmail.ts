"use server";

import dns from "node:dns/promises";

export interface EmailValidationResult {
  valid: boolean;
  normalizedEmail: string;
  error?: string;
  suggestion?: string;
}

const DOMAIN_TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.fr": "gmail.com",
  "gmail.sn": "gmail.com",
  "yaho.com": "yahoo.com",
  "yaho.fr": "yahoo.fr",
  "yahooo.com": "yahoo.com",
  "yahooo.fr": "yahoo.fr",
  "yhaoo.fr": "yahoo.fr",
  "yhaoo.com": "yahoo.com",
  "hotmial.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotamil.com": "hotmail.com",
  "hotmail.co": "hotmail.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "outlok.fr": "outlook.fr",
  "iclud.com": "icloud.com",
  "icoud.com": "icloud.com",
  "icluod.com": "icloud.com",
  "icloud.fr": "icloud.com",
  "ornage.fr": "orange.fr",
  "orang.sn": "orange.sn",
  "oragne.sn": "orange.sn",
};

const BLOCKED_DOMAINS = new Set([
  // Domaines fictifs / exemples
  "example.com",
  "example.fr",
  "example.org",
  "example.net",
  "test.com",
  "test.fr",
  "test.org",
  "fake.com",
  "fake.fr",
  "email.com",
  "domain.com",
  "invalid.com",
  "localhost",
  // Mails jetables / temporaires
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "cool.fr.nf",
  "jetable.fr.nf",
  "jetable.org",
  "jetable.com",
  "temp-mail.org",
  "temp-mail.io",
  "tempmail.com",
  "tempmail.net",
  "tempmailo.com",
  "tmpmail.org",
  "tmpmail.net",
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamailblock.com",
  "sharklasers.com",
  "grr.la",
  "pokemail.net",
  "10minutemail.com",
  "10minutemail.net",
  "10minmail.com",
  "trashmail.com",
  "trashmail.net",
  "trashmail.me",
  "getnada.com",
  "nada.email",
  "mohmal.com",
  "dispostable.com",
  "maildrop.cc",
  "fakeinbox.com",
  "throwawaymail.com",
  "mintemail.com",
  "mytemp.email",
  "emailondeck.com",
  "mailnesia.com",
  "spam4.me",
  "burnermail.io",
  "mailsac.com",
  "inboxkitten.com",
  "harakirimail.com",
  "moakt.com",
  "crazymailing.com",
]);

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error("DNS_TIMEOUT"), { code: "ETIMEOUT" })), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Vérifie côté serveur qu'une adresse e-mail est réellement utilisable :
 * 1. Format valide
 * 2. Détection de fautes de frappe sur les domaines courants (@gmial.com, etc.)
 * 3. Blocage des domaines fictifs et des boîtes jetables (yopmail, temp-mail…)
 * 4. Vérification DNS MX réelle (le domaine peut effectivement recevoir des e-mails)
 */
export async function validateEmailAction(rawEmail: string): Promise<EmailValidationResult> {
  const normalizedEmail = String(rawEmail || "").trim().toLowerCase();

  if (!normalizedEmail) {
    return { valid: false, normalizedEmail, error: "Veuillez renseigner votre adresse e-mail." };
  }

  const emailRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
  if (!emailRegex.test(normalizedEmail) || normalizedEmail.length > 254) {
    return {
      valid: false,
      normalizedEmail,
      error: "Cette adresse e-mail n'est pas valide. Vérifiez son format (ex. prenom@gmail.com).",
    };
  }

  const [localPart, domain] = normalizedEmail.split("@");
  if (!localPart || !domain || localPart.length > 64 || domain.startsWith(".") || domain.endsWith(".")) {
    return {
      valid: false,
      normalizedEmail,
      error: "Cette adresse e-mail n'est pas valide.",
    };
  }

  const tld = domain.split(".").pop() || "";
  if (tld.length < 2 || /^\d+$/.test(tld)) {
    return {
      valid: false,
      normalizedEmail,
      error: `Cette adresse e-mail n'existe pas (le domaine @${domain} est invalide).`,
    };
  }

  // 1. Faute de frappe fréquente sur un domaine connu
  if (DOMAIN_TYPOS[domain]) {
    const suggested = `${localPart}@${DOMAIN_TYPOS[domain]}`;
    return {
      valid: false,
      normalizedEmail,
      suggestion: suggested,
      error: `Cette adresse e-mail semble contenir une faute de frappe. Vouliez-vous dire ${suggested} ?`,
    };
  }

  // 2. Domaines fictifs ou boîtes jetables
  if (BLOCKED_DOMAINS.has(domain)) {
    return {
      valid: false,
      normalizedEmail,
      error: "Les adresses e-mail temporaires ou fictives ne sont pas acceptées. Utilisez votre vraie adresse e-mail.",
    };
  }

  // 3. Vérification DNS MX réelle (0 FCFA, instantanée)
  try {
    const mxRecords = await withTimeout(dns.resolveMx(domain), 3000);
    const hasValidMx = Array.isArray(mxRecords) && mxRecords.some((r) => r.exchange && r.exchange.trim() !== "" && r.exchange.trim() !== ".");
    if (!hasValidMx) {
      return {
        valid: false,
        normalizedEmail,
        error: `Cette adresse e-mail n'existe pas (le domaine @${domain} ne peut pas recevoir d'e-mails).`,
      };
    }
    return { valid: true, normalizedEmail };
  } catch (err: any) {
    const code = err?.code || "";

    // Domaine inexistant ou sans serveur mail configuré
    if (code === "ENOTFOUND" || code === "NXDOMAIN" || code === "ENODATA" || code === "EBADNAME") {
      // RFC 5321 : si ENODATA sur MX, vérifier si un enregistrement A existe avant de rejeter
      if (code === "ENODATA") {
        try {
          const aRecords = await withTimeout(dns.resolve4(domain), 2000);
          if (Array.isArray(aRecords) && aRecords.length > 0) {
            return { valid: true, normalizedEmail };
          }
        } catch {
          // Pas d'enregistrement A non plus -> domaine non valide
        }
      }

      return {
        valid: false,
        normalizedEmail,
        error: `Cette adresse e-mail n'existe pas (le domaine @${domain} est introuvable). Utilisez votre vraie adresse e-mail.`,
      };
    }

    // Erreur réseau DNS temporaire (timeout / SERVFAIL) : ne pas bloquer à tort un vrai client
    return { valid: true, normalizedEmail };
  }
}
