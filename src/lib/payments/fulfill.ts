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
  const via = `Bictorys · ${PAYMENT_METHOD_LABEL[p.method || ""] || "Paiement en ligne"}`;
  const now = new Date().toISOString();

  if (p.purpose === "invitation") {
    await admin.from("events").update({ status: "active" }).eq("id", p.target_id);
    await admin.from("transactions").insert([
      { event_id: p.target_id, libelle: p.label || "Achat invitation", montant: p.amount, type: "revenu", moyen_paiement: via, date: now },
    ]);
    safeRevalidate(["/admin", "/admin/budget", "/admin/evenements", `/admin/evenements/${p.target_id}`, "/dashboard", `/dashboard/events/${p.target_id}`]);
    return;
  }

  if (p.purpose === "carte") {
    await admin.from("cartes_virtuelles").update({ payment_status: "paid" }).eq("id", p.target_id);
    await admin.from("transactions").insert([
      { libelle: p.label || "Vente carte virtuelle", montant: p.amount, type: "revenu", moyen_paiement: via, date: now },
    ]);
    safeRevalidate(["/admin", "/admin/budget"]);
    return;
  }

  if (p.purpose === "campagne") {
    const plan = String((p.meta || {}).plan || "boost_7j") as CampaignPlanType;
    await activateCampaignAction(p.target_id, plan);
    await admin.from("transactions").insert([
      { libelle: p.label || "Boost prestataire", montant: p.amount, type: "revenu", moyen_paiement: via, date: now },
    ]);
    safeRevalidate(["/admin", "/admin/promotions", "/prestataire/publicite"]);
  }
}

function safeRevalidate(paths: string[]) {
  for (const path of paths) {
    try { revalidatePath(path); } catch { /* hors contexte de rendu */ }
  }
}
