/**
 * Livraison après paiement confirmé (appelé UNIQUEMENT par le webhook Bictorys vérifié,
 * ou par le mode simulation en développement). Idempotent : la ligne `paiements` ne passe
 * de 'pending' à 'completed' qu'une seule fois, et seule cette transition livre.
 */
import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { activateCampaignAction } from "@/app/actions/campaignActions";
import { PAYMENT_METHOD_LABEL } from "./pricing";
import type { CampaignPlanType } from "@/types/campaigns";

export type PaiementRow = {
  id: string;
  purpose: "invitation" | "carte" | "campagne";
  target_id: string;
  user_id: string | null;
  label: string | null;
  amount: number;
  method: string | null;
  status: "pending" | "completed" | "failed";
  provider_tx_id: string | null;
  meta: Record<string, unknown> | null;
};

/** Passe la ligne en 'completed' si elle était 'pending' ; renvoie la ligne si CETTE transition a eu lieu. */
export async function markCompleted(id: string, extra: { txId?: string } = {}): Promise<PaiementRow | null> {
  const admin = getSupabaseAdmin();
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: "completed", paid_at: now, updated_at: now };
  if (extra.txId) patch.provider_tx_id = extra.txId;
  const { data, error } = await admin
    .from("paiements")
    .update(patch)
    .eq("id", id)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return (data as PaiementRow) || null;
}

export async function markFailed(id: string, reason: string) {
  const admin = getSupabaseAdmin();
  await admin
    .from("paiements")
    .update({ status: "failed", failure_reason: reason.slice(0, 200), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending");
}

export async function fulfill(p: PaiementRow) {
  const admin = getSupabaseAdmin();
  const isDirect = (p.meta as Record<string, unknown> | null)?.flow === "direct";
  const providerLabel = isDirect ? "Paiement direct" : "Bictorys";
  const via = `${providerLabel} · ${PAYMENT_METHOD_LABEL[p.method || ""] || "Mobile Money"} · paiement ${p.id}`;

  // Livraison : une erreur ici fait échouer le webhook → Bictorys le renverra
  if (p.purpose === "invitation") {
    const { error } = await admin.from("events").update({ status: "active" }).eq("id", p.target_id);
    if (error) throw error;
    await recordRevenue({ event_id: p.target_id, libelle: p.label || "Achat invitation", categorie: "Invitation", montant: p.amount, description: via });
    safeRevalidate(["/admin", "/admin/paiements", "/admin/budget", "/admin/evenements", `/admin/evenements/${p.target_id}`, "/dashboard", `/dashboard/events/${p.target_id}`]);
    return;
  }

  if (p.purpose === "carte") {
    const { error } = await admin.from("cartes_virtuelles").update({ payment_status: "paid" }).eq("id", p.target_id);
    if (error) throw error;
    await recordRevenue({ libelle: p.label || "Vente carte virtuelle", categorie: "Carte virtuelle", montant: p.amount, description: via });
    safeRevalidate(["/admin", "/admin/paiements", "/admin/budget"]);
    return;
  }

  if (p.purpose === "campagne") {
    const plan = String((p.meta || {}).plan || "boost_7j") as CampaignPlanType;
    await activateCampaignAction(p.target_id, plan);
    await recordRevenue({ libelle: p.label || "Boost prestataire", categorie: "Boost prestataire", montant: p.amount, description: via });
    safeRevalidate(["/admin", "/admin/paiements", "/admin/promotions", "/prestataire/publicite"]);
  }
}

/** Recette de la plateforme (table transactions) — n'empêche pas la livraison si elle échoue, mais le signale. */
async function recordRevenue(t: { event_id?: string; libelle: string; categorie: string; montant: number; description: string }) {
  const admin = getSupabaseAdmin();
  const { error } = await admin.from("transactions").insert([{ ...t, type: "revenu", status: "Payé", date: new Date().toISOString() }]);
  if (error) console.error("[paiement] recette non enregistrée :", error.message, t.libelle);
}

function safeRevalidate(paths: string[]) {
  for (const path of paths) {
    try { revalidatePath(path); } catch { /* hors contexte de rendu */ }
  }
}
