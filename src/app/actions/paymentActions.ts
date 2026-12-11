"use server";

import { headers } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { bictorysConfig, createCharge, type PaymentMode } from "@/lib/payments/bictorys";
import { CARD_PRICE_FCFA, campaignPrice, invitationPrice, type PaymentPurpose } from "@/lib/payments/pricing";
import { fulfill, markCompleted, markFailed } from "@/lib/payments/fulfill";
import type { VirtualCard } from "@/lib/cartesService";

const PROD_URL = "https://evenium-concept-2.vercel.app";

type StartParams = {
  purpose: PaymentPurpose;
  targetId: string;
  mode: PaymentMode;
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
  // Bictorys refuse « localhost » : en local, le retour passe par le site public (même base de données)
  if (!origin || /localhost|127\.0\.0\.1/.test(origin)) return simulationEnabled() && origin ? origin : PROD_URL;
  return origin;
}

const cleanPhone = (v?: string) => (v || "").replace(/[^\d+]/g, "").slice(0, 20);

/**
 * Démarre un paiement Bictorys : le montant est fixé ici (jamais par le navigateur),
 * une ligne `paiements` 'pending' est créée AVANT l'appel (le webhook peut arriver avant la réponse),
 * puis on renvoie l'URL de la page de paiement hébergée.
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
      const { data: ev } = await admin.from("events").select("id, client_id, name, plan, format, status").eq("id", p.targetId).maybeSingle();
      if (!ev) return { ok: false, error: "Événement introuvable." };
      if (ev.client_id && ev.client_id !== user.id) return { ok: false, error: "Cet événement n'appartient pas à votre compte." };
      if (ev.status === "active") return { ok: false, error: "Cette invitation est déjà payée." };
      amount = invitationPrice(ev);
      label = `Invitation ${ev.format === "Carte" ? "carte" : "animée"} - ${ev.name || "Événement"}`;
    } else if (p.purpose === "carte") {
      const { data: card } = await admin.from("cartes_virtuelles").select("id, type, title, payment_status").eq("id", p.targetId).maybeSingle();
      if (!card) return { ok: false, error: "Carte introuvable." };
      if (card.payment_status === "paid") return { ok: false, error: "Cette carte est déjà payée." };
      amount = CARD_PRICE_FCFA;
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

    const simulate = simulationEnabled() && !bictorysConfig().configured;
    if (!bictorysConfig().configured && !simulate) {
      return { ok: false, error: "Le paiement en ligne est momentanément indisponible. Contactez-nous pour finaliser votre achat." };
    }

    const { data: row, error: insErr } = await admin
      .from("paiements")
      .insert([{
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
      }])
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

/** Crée la carte virtuelle côté serveur, toujours « en attente » : elle ne devient lisible qu'après paiement. */
export async function createPendingCardAction(card: VirtualCard): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const admin = getSupabaseAdmin();
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    const id = /^c_[a-z_]{1,8}_[a-z0-9]{4,12}$/i.test(card.id) ? card.id : `c_${Math.random().toString(36).slice(2, 10)}`;
    const { error } = await admin.from("cartes_virtuelles").insert([{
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
      amount: CARD_PRICE_FCFA,
      payment_method: card.paymentMethod,
      payment_status: "pending",
      created_at: new Date().toISOString(),
    }]);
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
export async function retryPaymentAction(id: string, mode?: PaymentMode): Promise<StartResult> {
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return { ok: false, error: "Paiement introuvable." };
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from("paiements")
    .select("purpose, target_id, method, meta, customer_name, customer_email, customer_phone")
    .eq("id", id)
    .maybeSingle();
  if (!data) return { ok: false, error: "Paiement introuvable." };
  return startCheckoutAction({
    purpose: data.purpose,
    targetId: data.target_id,
    mode: mode || (data.method as PaymentMode) || "mobile_money",
    plan: (data.meta as Record<string, unknown> | null)?.plan as string | undefined,
    customerName: data.customer_name || undefined,
    customerEmail: data.customer_email || undefined,
    customerPhone: data.customer_phone || undefined,
  });
}
