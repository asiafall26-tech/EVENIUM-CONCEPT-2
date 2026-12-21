"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { isSuperAdminEmail } from "@/lib/adminAuth";
import { bictorysConfig, createCharge, type PaymentMode } from "@/lib/payments/bictorys";
import {
  getDirectPaymentSettings,
  isDirectPaymentReady,
  makeReferenceCode,
  saveDirectPaymentSettings,
  type DirectPaymentSettings,
} from "@/lib/payments/directConfig";
import { cardPrice, campaignPrice, invitationPrice, type PaymentPurpose } from "@/lib/payments/pricing";
import { fetchModelPrices } from "@/lib/modelPricing";
import { resolveSingleAdminModelName } from "@/lib/payments/modelLabel";
import { fulfill, markCompleted, markFailed } from "@/lib/payments/fulfill";
import { sendPushToUser } from "@/lib/notifications/serverPush";
import type { VirtualCard } from "@/lib/cartesService";

const PROD_URL = "https://evenium-concept-2.vercel.app";

export type DirectChannel = "wave" | "orange_money";

type StartParams = {
  purpose: PaymentPurpose;
  targetId: string;
  mode: PaymentMode;
  /** Canal choisi par le client (Wave ou Orange Money) pour pré-sélectionner l'onglet sur la page de paiement direct */
  channel?: DirectChannel;
  plan?: string; // campagne
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
};

export type StartResult = { ok: true; checkoutUrl: string; paymentId: string } | { ok: false; error: string };

/** Mode simulation : uniquement hors production, et seulement si demandé explicitement. */
function simulationEnabled() {
  return process.env.NODE_ENV !== "production" && process.env.BICTORYS_SIMULATION === "1";
}

async function publicBaseUrl() {
  const env = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  if (env && !/localhost|127\.0\.0\.1/.test(env)) return env;
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const proto = h.get("x-forwarded-proto") || "https";
  const origin = host ? `${proto}://${host}` : "";
  if (!origin || /localhost|127\.0\.0\.1/.test(origin)) return simulationEnabled() && origin ? origin : PROD_URL;
  return origin;
}

const cleanPhone = (v?: string) => (v || "").replace(/[^\d+]/g, "").slice(0, 20);

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  if (isSuperAdminEmail(user.email)) return user;
  const admin = getSupabaseAdmin();
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role === "admin") return user;
  return null;
}

/** Retourne les modes de paiement actifs (utilisé par les écrans de checkout). */
export async function getAvailablePaymentModesAction(): Promise<{
  directMobileMoney: boolean;
  hasWave: boolean;
  hasOm: boolean;
  cardOnline: boolean;
}> {
  const direct = await getDirectPaymentSettings();
  const directReady = isDirectPaymentReady(direct);
  const bictorysReady = bictorysConfig().configured;
  return {
    directMobileMoney: directReady,
    hasWave: Boolean(direct.enabled && (direct.waveNumber || direct.waveLink)),
    hasOm: Boolean(direct.enabled && direct.omNumber),
    cardOnline: bictorysReady,
  };
}

/**
 * Démarre un paiement (Paiement Direct Wave / Orange Money en priorité, ou Bictorys si configuré).
 * Le montant est toujours calculé côté serveur — jamais par le navigateur.
 */
export async function startCheckoutAction(p: StartParams): Promise<StartResult> {
  try {
    if (p.mode !== "mobile_money" && p.mode !== "card") return { ok: false, error: "Moyen de paiement invalide." };
    if (!p.targetId) return { ok: false, error: "Achat introuvable." };
    const admin = getSupabaseAdmin();
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user || null;

    let amount = 0;
    let label = "";
    const meta: Record<string, unknown> = {};

    if (p.purpose === "invitation") {
      if (!user) return { ok: false, error: "Veuillez vous connecter pour finaliser le paiement." };
      const { data: ev } = await admin
        .from("events")
        .select("id, client_id, name, plan, format, status, invitation_model_id")
        .eq("id", p.targetId)
        .maybeSingle();
      if (!ev) return { ok: false, error: "Événement introuvable." };
      if (ev.client_id && ev.client_id !== user.id) return { ok: false, error: "Cet événement n'appartient pas à votre compte." };
      if (ev.status === "active") return { ok: false, error: "Cette invitation est déjà payée." };
      const [modelPrices, modelPublicName] = await Promise.all([
        fetchModelPrices(admin, true),
        resolveSingleAdminModelName(admin, ev.invitation_model_id),
      ]);
      amount = invitationPrice(ev, modelPrices);
      label = `${modelPublicName} — ${ev.name || "Événement"}`;
    } else if (p.purpose === "carte") {
      const [{ data: card }, modelPrices] = await Promise.all([
        admin.from("cartes_virtuelles").select("id, type, title, template_id, payment_status").eq("id", p.targetId).maybeSingle(),
        fetchModelPrices(admin, true),
      ]);
      if (!card) return { ok: false, error: "Carte introuvable." };
      if (card.payment_status === "paid") return { ok: false, error: "Cette carte est déjà payée." };
      amount = cardPrice(card.type, card.template_id, modelPrices);
      label = `Carte ${card.type === "voeu" ? "Vœu" : card.type === "mot_doux" ? "Mot doux" : "Invitation couple"} - ${card.title || ""}`.trim();
    } else if (p.purpose === "campagne") {
      if (!user) return { ok: false, error: "Veuillez vous connecter pour finaliser le paiement." };
      const plan = campaignPrice(p.plan || "");
      if (!plan) return { ok: false, error: "Formule de visibilité inconnue." };
      amount = plan.price;
      label = `Boost prestataire - ${plan.label}`;
      meta.plan = plan.plan;
    } else {
      return { ok: false, error: "Type d'achat inconnu." };
    }

    const directCfg = await getDirectPaymentSettings();
    const directReady = isDirectPaymentReady(directCfg);
    const bictorysReady = bictorysConfig().configured;
    const simulate = simulationEnabled() && !bictorysReady && !directReady;

    // 1. Paiement direct Wave / Orange Money (numéros de l'admin + validation 1 clic dans /admin/paiements)
    const useDirect = p.mode === "mobile_money" && directReady;
    if (useDirect) {
      const chosenChannel: DirectChannel =
        p.channel === "orange_money" && directCfg.omNumber
          ? "orange_money"
          : p.channel === "wave" && (directCfg.waveNumber || directCfg.waveLink)
            ? "wave"
            : directCfg.waveNumber || directCfg.waveLink
              ? "wave"
              : "orange_money";

      const { data: row, error: insErr } = await admin
        .from("paiements")
        .insert([
          {
            purpose: p.purpose,
            target_id: p.targetId,
            user_id: user?.id ?? null,
            label,
            amount,
            method: chosenChannel,
            customer_name: (p.customerName || "").trim().slice(0, 120) || null,
            customer_email: (p.customerEmail || user?.email || "").trim().toLowerCase().slice(0, 160) || null,
            customer_phone: cleanPhone(p.customerPhone) || null,
            meta: { ...meta, flow: "direct", channel: chosenChannel },
          },
        ])
        .select("id")
        .single();

      if (insErr || !row) {
        console.error("[paiement] insertion directe impossible", insErr?.message);
        return { ok: false, error: "Le paiement n'a pas pu être préparé. Réessayez dans un instant." };
      }

      const referenceCode = makeReferenceCode(row.id);
      await admin
        .from("paiements")
        .update({ meta: { ...meta, flow: "direct", channel: chosenChannel, referenceCode } })
        .eq("id", row.id);

      return { ok: true, checkoutUrl: `/paiement/direct?id=${row.id}`, paymentId: row.id };
    }

    // 2. Carte bancaire non activée pour le moment
    if (p.mode === "card" && !bictorysReady && !simulate) {
      if (directReady) {
        return {
          ok: false,
          error: "Veuillez sélectionner Wave ou Orange Money pour finaliser votre paiement.",
        };
      }
      return { ok: false, error: "Le paiement en ligne est momentanément indisponible. Contactez-nous pour finaliser votre achat." };
    }

    if (!bictorysReady && !simulate) {
      return {
        ok: false,
        error: "Le paiement en ligne est momentanément indisponible. Contactez notre équipe sur WhatsApp pour finaliser votre commande.",
      };
    }

    // 3. Flux Bictorys (si configuré) ou simulation locale
    const { data: row, error: insErr } = await admin
      .from("paiements")
      .insert([
        {
          purpose: p.purpose,
          target_id: p.targetId,
          user_id: user?.id ?? null,
          label,
          amount,
          method: p.mode,
          customer_name: (p.customerName || "").trim().slice(0, 120) || null,
          customer_email: (p.customerEmail || user?.email || "").trim().toLowerCase().slice(0, 160) || null,
          customer_phone: cleanPhone(p.customerPhone) || null,
          meta: { ...meta, simulation: simulate || undefined },
        },
      ])
      .select("id")
      .single();
    if (insErr || !row) {
      console.error("[paiement] insertion impossible", insErr?.message);
      return { ok: false, error: "Le paiement n'a pas pu être préparé. Réessayez dans un instant." };
    }

    const base = await publicBaseUrl();
    const back = `${base}/paiement/retour?id=${row.id}`;

    if (simulate) {
      const done = await markCompleted(row.id, { txId: `sim_${row.id.slice(0, 8)}` });
      if (done) await fulfill(done);
      return { ok: true, checkoutUrl: back, paymentId: row.id };
    }

    const charge = await createCharge({
      amount,
      reference: row.id,
      successUrl: back,
      errorUrl: `${back}&echec=1`,
      mode: p.mode,
      customerName: p.customerName,
      customerEmail: p.customerEmail || user?.email || undefined,
      customerPhone: cleanPhone(p.customerPhone) || undefined,
    });
    if (!charge.ok) {
      await markFailed(row.id, charge.error);
      return { ok: false, error: charge.error };
    }
    await admin.from("paiements").update({ provider_tx_id: charge.txId, updated_at: new Date().toISOString() }).eq("id", row.id);
    return { ok: true, checkoutUrl: charge.checkoutUrl, paymentId: row.id };
  } catch (err) {
    console.error("[paiement] startCheckoutAction", err);
    return { ok: false, error: "Le paiement n'a pas pu être initialisé. Réessayez dans un instant." };
  }
}

/* ==================== PAIEMENT DIRECT (CLIENT) ==================== */

export interface DirectCheckoutData {
  id: string;
  status: "pending" | "completed" | "failed";
  purpose: PaymentPurpose;
  targetId: string;
  amount: number;
  label: string;
  method: string;
  referenceCode: string;
  submittedAt: string | null;
  senderPhone: string;
  txRef: string;
  failureReason: string | null;
  merchant: {
    holderName: string;
    waveNumber: string;
    waveLink: string;
    omNumber: string;
    whatsappNumber: string;
    waitMinutes: number;
    instructions: string;
  };
}

/** Lu par /paiement/direct?id=<uuid> (identifiant UUID non devinable). */
export async function getDirectPaymentCheckoutAction(id: string): Promise<DirectCheckoutData | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return null;
  const admin = getSupabaseAdmin();
  const [{ data }, cfg] = await Promise.all([
    admin
      .from("paiements")
      .select("id, status, purpose, target_id, amount, label, method, customer_phone, provider_tx_id, failure_reason, meta")
      .eq("id", id)
      .maybeSingle(),
    getDirectPaymentSettings(),
  ]);
  if (!data) return null;
  const meta = (data.meta || {}) as Record<string, unknown>;
  return {
    id: data.id,
    status: data.status,
    purpose: data.purpose,
    targetId: data.target_id,
    amount: data.amount,
    label: data.label || "Commande Evenium",
    method: data.method || "wave",
    referenceCode: String(meta.referenceCode || makeReferenceCode(data.id)),
    submittedAt: typeof meta.submitted_at === "string" ? meta.submitted_at : null,
    senderPhone: String(meta.sender_phone || data.customer_phone || ""),
    txRef: String(meta.tx_ref || data.provider_tx_id || ""),
    failureReason: data.failure_reason || null,
    merchant: {
      holderName: cfg.holderName,
      waveNumber: cfg.waveNumber,
      waveLink: cfg.waveLink,
      omNumber: cfg.omNumber,
      whatsappNumber: cfg.whatsappNumber || cfg.waveNumber || cfg.omNumber,
      waitMinutes: cfg.waitMinutes || 5,
      instructions: cfg.instructions,
    },
  };
}

/** Le client confirme avoir effectué son transfert Wave / Orange Money. L'admin valide ensuite en 1 clic. */
export async function submitDirectPaymentProofAction(input: {
  id: string;
  channel: DirectChannel;
  senderPhone: string;
  txRef?: string;
}): Promise<{ ok: true; submittedAt: string } | { ok: false; error: string }> {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(input.id || "")) return { ok: false, error: "Paiement introuvable." };
    const phone = cleanPhone(input.senderPhone);
    if (phone.replace(/\D/g, "").length < 7) {
      return { ok: false, error: "Indiquez le numéro Wave ou Orange Money utilisé pour le transfert." };
    }
    const txRef = String(input.txRef || "").trim().slice(0, 80);
    const channel: DirectChannel = input.channel === "orange_money" ? "orange_money" : "wave";

    const admin = getSupabaseAdmin();
    const { data: row } = await admin
      .from("paiements")
      .select("id, status, amount, label, customer_name, meta")
      .eq("id", input.id)
      .maybeSingle();
    if (!row) return { ok: false, error: "Paiement introuvable." };
    if (row.status === "completed") return { ok: true, submittedAt: new Date().toISOString() };
    if (row.status === "failed") return { ok: false, error: "Ce paiement a été annulé. Veuillez relancer un nouveau paiement." };

    const now = new Date().toISOString();
    const prevMeta = (row.meta || {}) as Record<string, unknown>;
    const referenceCode = String(prevMeta.referenceCode || makeReferenceCode(row.id));
    const nextMeta = {
      ...prevMeta,
      flow: "direct",
      channel,
      referenceCode,
      sender_phone: phone,
      tx_ref: txRef || undefined,
      submitted_at: now,
    };

    const { error } = await admin
      .from("paiements")
      .update({
        method: channel,
        customer_phone: phone,
        provider_tx_id: txRef || null,
        meta: nextMeta,
        updated_at: now,
      })
      .eq("id", row.id)
      .eq("status", "pending");

    if (error) return { ok: false, error: "Impossible d'enregistrer votre confirmation. Réessayez." };

    // Alerte Push instantanée aux administrateurs (non bloquante)
    try {
      const { data: admins } = await admin
        .from("profiles")
        .select("id")
        .or("role.eq.admin,email.eq.saasevenium@gmail.com")
        .limit(10);
      const channelLabel = channel === "orange_money" ? "Orange Money" : "Wave";
      const amountFmt = Number(row.amount || 0).toLocaleString("fr-FR");
      await Promise.all(
        (admins || []).map((a) =>
          sendPushToUser(a.id, {
            title: `Nouveau paiement ${channelLabel} · ${amountFmt} FCFA`,
            body: `${row.customer_name || "Un client"} (${phone}) · Réf ${referenceCode}. Cliquez pour valider en 1 clic.`,
            url: "/admin/paiements",
            tag: `direct-pay-${row.id}`,
          }).catch(() => {}),
        ),
      );
    } catch {
      /* ne bloque jamais le client */
    }

    try {
      revalidatePath("/admin/paiements");
    } catch {
      /* hors contexte */
    }
    return { ok: true, submittedAt: now };
  } catch (err) {
    console.error("[paiement] submitDirectPaymentProofAction", err);
    return { ok: false, error: "Une erreur est survenue. Réessayez." };
  }
}

/* ==================== VALIDATION ADMIN (1 CLIC) ==================== */

export interface AdminPaymentItem {
  id: string;
  purpose: PaymentPurpose;
  target_id: string;
  label: string;
  amount: number;
  method: string;
  status: "pending" | "completed" | "failed";
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  provider_tx_id: string | null;
  failure_reason: string | null;
  created_at: string;
  paid_at: string | null;
  flow: "direct" | "bictorys";
  referenceCode: string;
  submittedAt: string | null;
  senderPhone: string | null;
  txRef: string | null;
  trashed: boolean;
  trashedAt: string | null;
  trashedReason: string | null;
  trashedBy: string | null;
}

export async function getDirectPaymentSettingsAdminAction(): Promise<{ ok: true; settings: DirectPaymentSettings } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  const settings = await getDirectPaymentSettings();
  return { ok: true, settings };
}

export async function saveDirectPaymentSettingsAdminAction(
  next: Partial<DirectPaymentSettings>,
): Promise<{ ok: true; settings: DirectPaymentSettings } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  try {
    const settings = await saveDirectPaymentSettings(next);
    revalidatePath("/admin/paiements");
    revalidatePath("/create");
    return { ok: true, settings };
  } catch (err) {
    console.error("[admin/paiements] save settings", err);
    return { ok: false, error: "Impossible d'enregistrer les paramètres." };
  }
}

export async function getAdminPaymentsListAction(): Promise<{ ok: true; items: AdminPaymentItem[] } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("paiements")
    .select("id, purpose, target_id, label, amount, method, status, customer_name, customer_email, customer_phone, provider_tx_id, failure_reason, created_at, paid_at, meta")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return { ok: false, error: error.message };

  const items: AdminPaymentItem[] = (data || []).map((row) => {
    const meta = (row.meta || {}) as Record<string, unknown>;
    return {
      id: row.id,
      purpose: row.purpose,
      target_id: row.target_id,
      label: row.label || "Commande Evenium",
      amount: Number(row.amount) || 0,
      method: row.method || "mobile_money",
      status: row.status,
      customer_name: row.customer_name || null,
      customer_email: row.customer_email || null,
      customer_phone: row.customer_phone || null,
      provider_tx_id: row.provider_tx_id || null,
      failure_reason: row.failure_reason || null,
      created_at: row.created_at,
      paid_at: row.paid_at || null,
      flow: meta.flow === "direct" ? "direct" : "bictorys",
      referenceCode: String(meta.referenceCode || makeReferenceCode(row.id)),
      submittedAt: typeof meta.submitted_at === "string" ? meta.submitted_at : null,
      senderPhone: typeof meta.sender_phone === "string" ? meta.sender_phone : row.customer_phone || null,
      txRef: typeof meta.tx_ref === "string" ? meta.tx_ref : row.provider_tx_id || null,
      trashed: Boolean(meta.trashed),
      trashedAt: typeof meta.trashed_at === "string" ? meta.trashed_at : null,
      trashedReason: typeof meta.trashed_reason === "string" ? meta.trashed_reason : null,
      trashedBy: typeof meta.trashed_by === "string" ? meta.trashed_by : null,
    };
  });
  return { ok: true, items };
}

/** Nombre de paiements directs en attente de validation (hors corbeille, pour la pastille du menu Admin). */
export async function getPendingDirectPaymentsCountAction(): Promise<number> {
  const user = await requireAdmin();
  if (!user) return 0;
  const admin = getSupabaseAdmin();
  const { data } = await admin.from("paiements").select("id, meta").eq("status", "pending").limit(500);
  return (data || []).filter((r) => {
    const meta = (r.meta || {}) as Record<string, unknown>;
    return !meta.trashed && meta.flow === "direct" && Boolean(meta.submitted_at);
  }).length;
}

/** Valide un paiement en 1 clic côté admin : marque payé + active automatiquement l'invitation / carte / boost. */
export async function approveAdminPaymentAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return { ok: false, error: "Identifiant de paiement invalide." };
  try {
    const done = await markCompleted(id);
    if (!done) return { ok: false, error: "Ce paiement est déjà validé ou annulé." };
    await fulfill(done);
    revalidatePath("/admin/paiements");
    revalidatePath("/admin/budget");
    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    console.error("[admin/paiements] approve", err);
    return { ok: false, error: "Erreur lors de l'activation. Réessayez." };
  }
}

/** Refuse / annule un paiement en attente côté admin. */
export async function rejectAdminPaymentAction(id: string, reason = "Paiement non reçu"): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return { ok: false, error: "Identifiant de paiement invalide." };
  try {
    await markFailed(id, reason.trim() || "Paiement non reçu");
    revalidatePath("/admin/paiements");
    revalidatePath("/admin/budget");
    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    console.error("[admin/paiements] reject", err);
    return { ok: false, error: "Impossible de refuser ce paiement." };
  }
}

/** Déplace un paiement dans la corbeille (exclu de la comptabilité, conservé pour transparence et restaurable). */
export async function trashAdminPaymentAction(
  id: string,
  reason = "Test interne",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return { ok: false, error: "Identifiant de paiement invalide." };
  try {
    const admin = getSupabaseAdmin();
    const { data: row, error: fetchErr } = await admin.from("paiements").select("id, meta").eq("id", id).maybeSingle();
    if (fetchErr || !row) return { ok: false, error: "Paiement introuvable." };

    const meta = (row.meta || {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    const { error } = await admin
      .from("paiements")
      .update({
        meta: {
          ...meta,
          trashed: true,
          trashed_at: now,
          trashed_reason: reason.trim().slice(0, 140) || "Test interne",
          trashed_by: user.email || user.id,
        },
        updated_at: now,
      })
      .eq("id", id);

    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/paiements");
    revalidatePath("/admin/budget");
    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    console.error("[admin/paiements] trash", err);
    return { ok: false, error: "Impossible de déplacer ce paiement dans la corbeille." };
  }
}

/** Restaure un paiement depuis la corbeille vers la comptabilité active. */
export async function restoreAdminPaymentAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return { ok: false, error: "Identifiant de paiement invalide." };
  try {
    const admin = getSupabaseAdmin();
    const { data: row, error: fetchErr } = await admin.from("paiements").select("id, meta").eq("id", id).maybeSingle();
    if (fetchErr || !row) return { ok: false, error: "Paiement introuvable." };

    const meta = { ...((row.meta || {}) as Record<string, unknown>) };
    delete meta.trashed;
    delete meta.trashed_at;
    delete meta.trashed_reason;
    delete meta.trashed_by;

    const { error } = await admin
      .from("paiements")
      .update({ meta, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/paiements");
    revalidatePath("/admin/budget");
    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    console.error("[admin/paiements] restore", err);
    return { ok: false, error: "Impossible de restaurer ce paiement." };
  }
}

/** Supprime définitivement un paiement déjà présent dans la corbeille. */
export async function permanentlyDeleteAdminPaymentAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return { ok: false, error: "Identifiant de paiement invalide." };
  try {
    const admin = getSupabaseAdmin();
    const { data: row, error: fetchErr } = await admin.from("paiements").select("id, meta").eq("id", id).maybeSingle();
    if (fetchErr || !row) return { ok: false, error: "Paiement introuvable." };

    const meta = (row.meta || {}) as Record<string, unknown>;
    if (!meta.trashed) {
      return { ok: false, error: "Placez d'abord ce paiement dans la corbeille avant une suppression définitive." };
    }

    const { error } = await admin.from("paiements").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/admin/paiements");
    revalidatePath("/admin/budget");
    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    console.error("[admin/paiements] permanent delete", err);
    return { ok: false, error: "Impossible de supprimer définitivement ce paiement." };
  }
}

/** Vide entièrement la corbeille des paiements supprimés. */
export async function emptyAdminPaymentTrashAction(): Promise<{ ok: true; deletedCount: number } | { ok: false; error: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: "Accès réservé à l'administrateur." };
  try {
    const admin = getSupabaseAdmin();
    const { data, error: fetchErr } = await admin.from("paiements").select("id, meta").limit(500);
    if (fetchErr) return { ok: false, error: fetchErr.message };

    const trashedIds = (data || [])
      .filter((r) => Boolean(((r.meta || {}) as Record<string, unknown>).trashed))
      .map((r) => r.id);

    if (trashedIds.length === 0) {
      return { ok: true, deletedCount: 0 };
    }

    const { error } = await admin.from("paiements").delete().in("id", trashedIds);
    if (error) return { ok: false, error: error.message };

    revalidatePath("/admin/paiements");
    revalidatePath("/admin/budget");
    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin");
    return { ok: true, deletedCount: trashedIds.length };
  } catch (err) {
    console.error("[admin/paiements] empty trash", err);
    return { ok: false, error: "Impossible de vider la corbeille." };
  }
}

/* ==================== CARTES & STATUT ==================== */

/** Crée la carte virtuelle côté serveur, toujours « en attente » : elle ne devient lisible qu'après paiement. */
export async function createPendingCardAction(card: VirtualCard): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const admin = getSupabaseAdmin();
    const supabase = await createClient();
    const [{ data: auth }, modelPrices] = await Promise.all([
      supabase.auth.getUser(),
      fetchModelPrices(admin, true),
    ]);
    const id = /^c_[a-z_]{1,8}_[a-z0-9]{4,12}$/i.test(card.id) ? card.id : `c_${Math.random().toString(36).slice(2, 10)}`;
    const { error } = await admin.from("cartes_virtuelles").insert([
      {
        id,
        user_id: auth?.user?.id ?? null,
        type: card.type,
        occasion_id: card.occasionId,
        occasion_name: card.occasionName,
        template_id: card.templateId,
        sender_name: card.senderName,
        recipient_name: card.recipientName,
        kicker: card.kicker,
        title: card.title,
        message: card.message,
        music: card.music,
        photo_url: card.photoUrl,
        rendez_vous_date: card.rendezVousDate,
        rendez_vous_time: card.rendezVousTime,
        rendez_vous_place: card.rendezVousPlace,
        dress_code: card.dressCode,
        partner_response: "pending",
        buyer_name: card.buyerName,
        buyer_email: card.buyerEmail,
        buyer_phone: card.buyerPhone,
        amount: cardPrice(card.type, card.templateId, modelPrices),
        payment_method: card.paymentMethod,
        payment_status: "pending",
        created_at: new Date().toISOString(),
      },
    ]);
    if (error) {
      console.error("[paiement] carte", error.message);
      return { ok: false, error: "Votre carte n'a pas pu être enregistrée. Réessayez." };
    }
    return { ok: true, id };
  } catch (err) {
    console.error("[paiement] createPendingCardAction", err);
    return { ok: false, error: "Votre carte n'a pas pu être enregistrée. Réessayez." };
  }
}

export type PaymentStatus = {
  status: "pending" | "completed" | "failed";
  purpose: PaymentPurpose;
  targetId: string;
  amount: number;
  label: string | null;
  method: string | null;
  plan?: string;
};

/** Retourne le dernier paiement en attente pour un événement du client connecté (évite les doubles paiements). */
export async function getEventPendingPaymentAction(eventId: string): Promise<{
  paymentId: string;
  referenceCode: string;
  method: string;
  amount: number;
  submittedAt: string | null;
} | null> {
  if (!eventId) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = getSupabaseAdmin();
  const { data: ev } = await admin.from("events").select("id, client_id").eq("id", eventId).maybeSingle();
  if (!ev || (ev.client_id && ev.client_id !== user.id)) return null;

  const { data } = await admin
    .from("paiements")
    .select("id, method, amount, meta")
    .eq("purpose", "invitation")
    .eq("target_id", eventId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return null;
  const meta = (data.meta || {}) as Record<string, unknown>;
  return {
    paymentId: data.id,
    referenceCode: String(meta.referenceCode || makeReferenceCode(data.id)),
    method: data.method || "wave",
    amount: Number(data.amount) || 0,
    submittedAt: typeof meta.submitted_at === "string" ? meta.submitted_at : null,
  };
}

/** Lu par la page de retour (identifiant UUID non devinable ; aucune donnée personnelle renvoyée). */
export async function getPaymentStatusAction(id: string): Promise<PaymentStatus | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return null;
  const admin = getSupabaseAdmin();
  const { data } = await admin.from("paiements").select("status, purpose, target_id, amount, label, method, meta").eq("id", id).maybeSingle();
  if (!data) return null;
  return {
    status: data.status,
    purpose: data.purpose,
    targetId: data.target_id,
    amount: data.amount,
    label: data.label,
    method: data.method,
    plan: (data.meta as Record<string, unknown> | null)?.plan as string | undefined,
  };
}

/** Relance un paiement échoué / abandonné pour le même achat. */
export async function retryPaymentAction(id: string, mode?: PaymentMode, channel?: DirectChannel): Promise<StartResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return { ok: false, error: "Paiement introuvable." };
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from("paiements")
    .select("purpose, target_id, method, meta, customer_name, customer_email, customer_phone")
    .eq("id", id)
    .maybeSingle();
  if (!data) return { ok: false, error: "Paiement introuvable." };
  const resolvedMode: PaymentMode = mode || (data.method === "card" ? "card" : "mobile_money");
  const resolvedChannel: DirectChannel | undefined =
    channel || (data.method === "orange_money" ? "orange_money" : data.method === "wave" ? "wave" : undefined);
  return startCheckoutAction({
    purpose: data.purpose,
    targetId: data.target_id,
    mode: resolvedMode,
    channel: resolvedChannel,
    plan: (data.meta as Record<string, unknown> | null)?.plan as string | undefined,
    customerName: data.customer_name || undefined,
    customerEmail: data.customer_email || undefined,
    customerPhone: data.customer_phone || undefined,
  });
}
