/**
 * Tarifs Evenium (FCFA) — source unique utilisée par le serveur pour fixer le montant d'un paiement.
 * Le montant n'est JAMAIS pris depuis le navigateur.
 */
import { CAMPAIGN_PLANS, type CampaignPlanType } from "@/types/campaigns";

export type PaymentPurpose = "invitation" | "carte" | "campagne";

/** Barème officiel (FCFA) */
export const STATIC_CARD_PRICE_FCFA = 2000;
export const ANIMATED_INVITATION_PRICE_FCFA = 14000;
export const MOT_DOUX_PRICE_FCFA = 1500;
export const VOEU_PRICE_FCFA = 1500;
export const COUPLE_PRICE_FCFA = 5000;

/** Prix d'un modèle selon son format / service (`animée`, `carte`, `voeu`, `mot_doux`, `couple`). */
export function modelPriceFcfa(kind?: string | null): number {
  const k = (kind || "").toLowerCase().trim();
  if (k === "carte" || k === "statique" || k === "static") return STATIC_CARD_PRICE_FCFA;
  if (k === "mot_doux" || k === "mots_doux" || k === "mot doux" || k === "mots doux") return MOT_DOUX_PRICE_FCFA;
  if (k === "voeu" || k === "voeux" || k === "vœu" || k === "vœux") return VOEU_PRICE_FCFA;
  if (k === "couple" || k === "invitation_couple") return COUPLE_PRICE_FCFA;
  return ANIMATED_INVITATION_PRICE_FCFA;
}

/** Invitation achetée depuis le studio : services courts à prix fixe, sinon carte statique / invitation animée. */
export function invitationPrice(ev: { plan?: string | null; format?: string | null }): number {
  const plan = (ev.plan || "").toLowerCase().trim();
  if (plan.includes("mot doux") || plan.includes("mots doux") || plan === "mot_doux") return MOT_DOUX_PRICE_FCFA;
  if (plan.includes("vœu") || plan.includes("voeu")) return VOEU_PRICE_FCFA;
  if (plan === "couple" || plan.includes("couple")) return COUPLE_PRICE_FCFA;
  const fmt = (ev.format || "").toLowerCase().trim();
  return fmt === "carte" || fmt === "statique" || fmt === "static"
    ? STATIC_CARD_PRICE_FCFA
    : ANIMATED_INVITATION_PRICE_FCFA;
}

/** Tarif d'une carte virtuelle (pages Vœux / Mots doux / Couple). */
export function cardPrice(cardType?: string | null): number {
  const t = (cardType || "").toLowerCase().trim();
  if (t === "invitation_couple" || t === "couple") return COUPLE_PRICE_FCFA;
  if (t === "mot_doux" || t === "mots_doux") return MOT_DOUX_PRICE_FCFA;
  return VOEU_PRICE_FCFA;
}

/** Tarif de base cartes virtuelles (Vœux / Mots doux). */
export const CARD_PRICE_FCFA = VOEU_PRICE_FCFA;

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
