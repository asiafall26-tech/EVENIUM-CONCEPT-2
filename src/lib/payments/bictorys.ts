/**
 * Adaptateur Bictorys (page de paiement hébergée : Mobile Money UEMOA + carte bancaire).
 * Docs : https://docs.bictorys.com/ — intégration tirée du skill « izisaas mobile money ».
 *
 * ⚠️  Bictorys est derrière un pare-feu AWS (WAF Bot Control) qui bloque l'empreinte TLS
 * du `fetch` de Node (undici) : on passe par `curl` en sous-processus, avec des arguments
 * MINIMAUX (ne pas ajouter -s, -A, User-Agent, Accept… sinon le WAF bloque à nouveau).
 * Si `curl` n'existe pas sur la machine, on retombe sur `fetch`.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import crypto from "node:crypto";

const execFileP = promisify(execFile);

const API_LIVE = "https://api.bictorys.com";
const API_SANDBOX = "https://api.test.bictorys.com";
const TIMEOUT_MS = 15_000;
const MAX_TRIES = 3;

export type PaymentMode = "mobile_money" | "card";

export function bictorysConfig() {
  const apiKey = (process.env.BICTORYS_API_KEY || "").trim();
  const webhookSecret = (process.env.BICTORYS_WEBHOOK_SECRET || "").trim();
  return {
    apiKey,
    webhookSecret,
    configured: apiKey.length >= 10,
    sandbox: apiKey.startsWith("test_"),
    country: (process.env.BICTORYS_MERCHANT_COUNTRY || "SN").trim().toUpperCase(),
  };
}

function apiUrl(apiKey: string) {
  return apiKey.startsWith("test_") ? API_SANDBOX : API_LIVE;
}

type RawRes = { ok: boolean; status: number; text: string };

function parseRawHttp(raw: string): { status: number; body: string } {
  // curl -i peut renvoyer plusieurs blocs d'en-têtes (100 Continue, proxy) : on garde le dernier
  let rest = raw;
  let status = 0;
  for (;;) {
    const m = rest.match(/^HTTP\/[\d.]+\s+(\d+)/);
    if (!m) break;
    status = parseInt(m[1], 10);
    const sep = rest.search(/\r?\n\r?\n/);
    if (sep < 0) return { status, body: "" };
    const after = rest.slice(sep).replace(/^\r?\n\r?\n/, "");
    if (/^HTTP\/[\d.]+\s+\d+/.test(after)) { rest = after; continue; }
    return { status, body: after };
  }
  return { status, body: rest };
}

async function curlOnce(url: string, init: { method: string; headers: Record<string, string>; body?: string }): Promise<RawRes> {
  // Arguments minimaux — NE PAS EN AJOUTER (empreinte WAF).
  const args = ["-i", "-X", init.method];
  for (const [k, v] of Object.entries(init.headers)) args.push("-H", `${k}: ${v}`);
  if (init.body) args.push("-d", init.body);
  args.push(url);
  const { stdout } = await execFileP("curl", args, { timeout: TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024, windowsHide: true });
  const { status, body } = parseRawHttp(stdout);
  return { ok: status >= 200 && status < 300, status, text: body };
}

async function fetchOnce(url: string, init: { method: string; headers: Record<string, string>; body?: string }): Promise<RawRes> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { method: init.method, headers: init.headers, body: init.body, signal: ctl.signal, cache: "no-store" });
    return { ok: r.ok, status: r.status, text: await r.text() };
  } finally {
    clearTimeout(t);
  }
}

let curlMissing = false;
const isWafBlock = (r: RawRes) => r.status === 403 && /forbidden/i.test(r.text) && !r.text.trim().startsWith("{");

async function bictorysFetch(url: string, init: { method: string; headers: Record<string, string>; body?: string }): Promise<RawRes> {
  let last: RawRes = { ok: false, status: 0, text: "" };
  for (let i = 0; i < MAX_TRIES; i++) {
    try {
      if (!curlMissing) {
        try {
          last = await curlOnce(url, init);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === "ENOENT") { curlMissing = true; last = await fetchOnce(url, init); }
          else throw e;
        }
      } else {
        last = await fetchOnce(url, init);
      }
      if (!isWafBlock(last)) return last;
    } catch (e) {
      last = { ok: false, status: 0, text: (e as Error).message };
    }
    if (i < MAX_TRIES - 1) await new Promise((r) => setTimeout(r, 2000 * 2 ** i)); // 2 s, 4 s
  }
  return last;
}

export type ChargeParams = {
  amount: number; // FCFA entiers
  reference: string; // id de la ligne `paiements` (revient dans le webhook)
  successUrl: string;
  errorUrl: string;
  mode: PaymentMode;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
};

export async function createCharge(p: ChargeParams): Promise<{ ok: true; txId: string; checkoutUrl: string } | { ok: false; error: string }> {
  const cfg = bictorysConfig();
  if (!cfg.configured) return { ok: false, error: "Le paiement Bictorys n'est pas encore configuré (clé API manquante)." };
  // Le WAF Bictorys rejette tout corps de requête contenant « localhost »
  if (/localhost|127\.0\.0\.1/.test(p.successUrl + p.errorUrl)) {
    return { ok: false, error: "Bictorys refuse les adresses localhost : utilisez l'URL publique du site." };
  }
  const body = {
    amount: Math.round(p.amount),
    currency: "XOF",
    country: cfg.country, // pays du marchand (pas de l'acheteur)
    paymentReference: p.reference,
    successRedirectUrl: p.successUrl,
    errorRedirectUrl: p.errorUrl,
    ErrorRedirectUrl: p.errorUrl, // les deux casses : Bictorys est sensible à la casse selon les versions
    customerObject: {
      name: p.customerName || "Client Evenium",
      email: p.customerEmail || "",
      phone: p.customerPhone || "",
      city: "Dakar",
      country: cfg.country,
      locale: "fr-FR",
    },
  };
  const res = await bictorysFetch(`${apiUrl(cfg.apiKey)}/pay/v1/charges`, {
    method: "POST",
    headers: { "X-Api-Key": cfg.apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error("[bictorys] charge refusée", res.status, res.text.slice(0, 300));
    return {
      ok: false,
      error: isWafBlock(res)
        ? "Le service de paiement est momentanément injoignable. Réessayez dans un instant."
        : "Le paiement n'a pas pu être initialisé. Réessayez dans un instant.",
    };
  }
  let data: { transactionId?: string; chargeId?: string; id?: string; link?: string; redirectUrl?: string; checkoutUrl?: string };
  try { data = JSON.parse(res.text); } catch { return { ok: false, error: "Réponse inattendue du service de paiement." }; }
  const txId = data.transactionId || data.chargeId || data.id;
  let checkoutUrl = data.link || data.redirectUrl || data.checkoutUrl;
  if (!txId || !checkoutUrl) return { ok: false, error: "Réponse incomplète du service de paiement." };
  try {
    const u = new URL(checkoutUrl);
    if (!u.searchParams.has("payment_category")) u.searchParams.set("payment_category", p.mode); // pré-sélectionne l'onglet
    checkoutUrl = u.toString();
  } catch { /* URL renvoyée telle quelle */ }
  return { ok: true, txId, checkoutUrl };
}

/* ---------------- Webhook ---------------- */

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Vérifie la signature : mode HMAC (X-Webhook-Signature + X-Webhook-Timestamp) ou clé statique (X-Secret-Key). */
export function verifyWebhook(headers: Headers, rawBody: string): { ok: true } | { ok: false; error: string } {
  const { webhookSecret } = bictorysConfig();
  if (!webhookSecret) return { ok: false, error: "BICTORYS_WEBHOOK_SECRET manquant" };
  const sig = headers.get("x-webhook-signature");
  const ts = headers.get("x-webhook-timestamp");
  if (sig && ts) {
    let t = parseInt(ts, 10);
    if (t > 0 && t < 10_000_000_000) t *= 1000; // secondes → ms
    if (!t || Math.abs(Date.now() - t) > 5 * 60_000) return { ok: false, error: "horodatage hors tolérance" };
    const expected = crypto.createHmac("sha256", webhookSecret).update(`${ts}.${rawBody}`).digest("hex");
    return safeEqual(sig.trim().toLowerCase(), expected) ? { ok: true } : { ok: false, error: "signature HMAC invalide" };
  }
  const key = headers.get("x-secret-key");
  if (!key) return { ok: false, error: "aucun en-tête de signature" };
  return safeEqual(key.trim(), webhookSecret) ? { ok: true } : { ok: false, error: "X-Secret-Key invalide" };
}

export type BictorysEvent = {
  txId: string;
  status: "completed" | "failed" | "pending";
  amount?: number;
  currency?: string;
  reference?: string;
  method?: string;
  reason?: string;
};

export function parseWebhook(body: unknown): BictorysEvent | null {
  const root = (body || {}) as Record<string, unknown>;
  // Certains envois emballent la charge dans `data`
  const b = (root.data && typeof root.data === "object" ? { ...root, ...(root.data as object) } : root) as Record<string, unknown>;
  const txId = String(b.transactionId || b.chargeId || b.id || "");
  const reference = b.paymentReference ? String(b.paymentReference) : undefined;
  if (!txId && !reference) return null;
  const raw = String(b.status || b.event || root.event || "").toLowerCase();
  const amount = typeof b.amount === "number" ? b.amount : typeof b.amount === "string" && b.amount.trim() ? Number(b.amount) : undefined;
  const base = { txId, amount, currency: b.currency ? String(b.currency) : undefined, reference, method: b.paymentMethod ? String(b.paymentMethod) : undefined };
  if (raw.includes("succe") || raw === "paid" || raw === "completed") return { ...base, status: "completed" };
  if (raw.includes("fail") || raw.includes("cancel") || raw.includes("expire") || raw.includes("reject")) return { ...base, status: "failed", reason: raw };
  return { ...base, status: "pending" };
}
