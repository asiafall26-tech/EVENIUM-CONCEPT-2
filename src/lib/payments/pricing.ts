/**
 * Tarifs Evenium (FCFA) — source unique utilisée par le serveur pour fixer le montant d'un paiement.
 * Le montant n'est JAMAIS pris depuis le navigateur.
 */
import { CAMPAIGN_PLANS, type CampaignPlanType } from "@/types/campaigns";

export type PaymentPurpose = "invitation" | "carte" | "campagne";

/** Invitation achetée depuis le studio : services courts à prix fixe, sinon carte statique / invitation animée. */
export function invitationPrice(ev: { plan?: string | null; format?: string | null }): number {
  const plan = (ev.plan || "").toLowerCase();
  if (plan.includes("mots doux")) return 1000;
  if (plan.includes("vœux") || plan.includes("voeux")) return 2000;
  if (plan === "couple") return 4000;
  return ev.format === "Carte" || ev.format === "Statique" ? 7500 : 10000;
}

/** Cartes virtuelles (pages Vœux / Mots doux). */
export const CARD_PRICE_FCFA = 3900;

export function campaignPrice(plan: string): { plan: CampaignPlanType; price: number; label: string } | null {
  const p = CAMPAIGN_PLANS.find((x) => x.id === plan);
  return p ? { plan: p.id as CampaignPlanType, price: p.priceFcfa, label: p.name } : null;
}

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  mobile_money: "Mobile Money",
  wave: "Wave",
  orange_money: "Orange Money",
  card: "Carte bancaire",
};
