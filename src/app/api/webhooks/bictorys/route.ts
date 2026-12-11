import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { parseWebhook, verifyWebhook } from "@/lib/payments/bictorys";
import { fulfill, markCompleted, markFailed } from "@/lib/payments/fulfill";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Webhook Bictorys → à déclarer dans le tableau de bord Bictorys (Développeurs › Webhooks) :
 *   https://<domaine>/api/webhooks/bictorys
 * Ordre : signature (corps brut) → anti-rejeu → contrôle du montant → passage 'completed' une seule fois → livraison.
 * On ne livre JAMAIS sur la simple redirection de retour : seul ce webhook signé fait foi.
 */
export async function POST(req: Request) {
  const raw = await req.text(); // corps brut : la signature porte sur les octets, pas sur le JSON reparsé

  const v = verifyWebhook(req.headers, raw);
  if (!v.ok) {
    console.warn("[bictorys] webhook refusé :", v.error);
    return NextResponse.json({ error: "signature" }, { status: 401 });
  }

  let body: unknown;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "json" }, { status: 400 }); }
  const ev = parseWebhook(body);
  if (!ev) return NextResponse.json({ received: true, ignored: true });

  const admin = getSupabaseAdmin();

  // Anti-rejeu : Bictorys n'envoie pas d'identifiant d'événement stable → empreinte du corps
  const eventId = `bictorys-${crypto.createHash("sha256").update(raw).digest("hex").slice(0, 40)}`;
  const { error: dupErr } = await admin.from("paiements_webhook_events").insert([{ event_id: eventId }]);
  if (dupErr) {
    if (dupErr.code === "23505") return NextResponse.json({ received: true, deduped: true });
    console.error("[bictorys] table anti-rejeu :", dupErr.message);
  }

  // Retrouver la ligne : par notre référence, sinon par l'identifiant Bictorys
  let q = admin.from("paiements").select("id, amount, status, provider_tx_id");
  q = ev.reference && /^[0-9a-f-]{36}$/i.test(ev.reference) ? q.eq("id", ev.reference) : q.eq("provider_tx_id", ev.txId);
  const { data: row } = await q.maybeSingle();
  if (!row) {
    console.warn("[bictorys] paiement inconnu", ev.reference || ev.txId);
    return NextResponse.json({ received: true, unknown: true });
  }

  if (ev.status === "pending") return NextResponse.json({ received: true });

  if (ev.status === "failed") {
    await markFailed(row.id, ev.reason || "échec");
    return NextResponse.json({ received: true });
  }

  // Montant falsifié ou incohérent : on refuse de livrer
  if (typeof ev.amount === "number" && Math.round(ev.amount) !== row.amount) {
    console.error("[bictorys] montant incohérent", row.id, ev.amount, "≠", row.amount);
    await markFailed(row.id, `montant incohérent (${ev.amount})`);
    return NextResponse.json({ received: true, mismatch: true });
  }
  if (ev.currency && ev.currency.toUpperCase() !== "XOF") {
    await markFailed(row.id, `devise inattendue (${ev.currency})`);
    return NextResponse.json({ received: true, mismatch: true });
  }

  let done = null;
  try {
    done = await markCompleted(row.id, { txId: ev.txId || undefined });
    if (done) await fulfill(done); // seule la transition pending → completed livre (idempotence)
  } catch (err) {
    console.error("[bictorys] livraison", err);
    // Livraison ratée : on remet en attente et on libère l'empreinte pour que la relance Bictorys retente
    if (done) await admin.from("paiements").update({ status: "pending", paid_at: null }).eq("id", row.id);
    await admin.from("paiements_webhook_events").delete().eq("event_id", eventId);
    return NextResponse.json({ error: "livraison" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
