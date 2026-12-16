"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Gift,
  Heart,
  Mail,
  Copy,
  Check,
  Share2,
  ExternalLink,
  Calendar,
  Clock,
  MapPin,
  ArrowRight,
} from "lucide-react";
import { getLocalVaultCards, type VirtualCard } from "@/lib/cartesService";
import { parseCardTrackingNote } from "@/lib/personalCardMode";
import { createClient } from "@/utils/supabase/client";

const VELVET =
  "radial-gradient(120% 90% at 100% 0%, rgba(201,164,94,0.22) 0%, transparent 55%), linear-gradient(150deg, #2a1c10 0%, #1a110a 55%, #120b06 100%)";

/** Achat sans quitter le dashboard : le studio s'ouvre directement sur la bonne catégorie. */
const OFFERS = [
  { icon: Gift, title: "Vœux", text: "Une carte qui fait plaisir", price: "1 500 F", href: "/dashboard/new?cat=voeux", featured: false },
  { icon: Heart, title: "Couple", text: "Un rendez-vous à deux", price: "5 000 F", href: "/dashboard/new?cat=couple", featured: true },
  { icon: Mail, title: "Mot doux", text: "Un message pour une personne", price: "1 500 F", href: "/dashboard/new?cat=mots_doux", featured: false },
];

export default function DashboardCartesPage() {
  const [cards, setCards] = useState<VirtualCard[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadCards = async () => {
      const byId = new Map<string, VirtualCard>();
      // 1. Cartes locales déjà validées uniquement (jamais les cartes impayées)
      for (const c of getLocalVaultCards()) {
        if (c.paymentStatus === "paid") byId.set(c.id, c);
      }
      // 2. Cartes payées enregistrées dans Supabase pour l'utilisateur connecté (synchronisées multi-appareils)
      try {
        const supabase = createClient();
        const { data: auth } = await supabase.auth.getUser();
        if (auth?.user) {
          const { data: rows } = await supabase
            .from("cartes_virtuelles")
            .select("*")
            .eq("user_id", auth.user.id)
            .eq("payment_status", "paid")
            .order("created_at", { ascending: false });
          for (const r of rows || []) {
            byId.set(r.id, {
              id: r.id,
              type: r.type,
              occasionId: r.occasion_id || "",
              occasionName: r.occasion_name || "",
              templateId: r.template_id || "",
              senderName: r.sender_name || "",
              recipientName: r.recipient_name || "",
              kicker: r.kicker || "",
              title: r.title || "",
              message: r.message || "",
              music: r.music || undefined,
              photoUrl: r.photo_url || undefined,
              rendezVousDate: r.rendez_vous_date || undefined,
              rendezVousTime: r.rendez_vous_time || undefined,
              rendezVousPlace: r.rendez_vous_place || undefined,
              dressCode: r.dress_code || undefined,
              partnerResponse: r.partner_response || "pending",
              partnerResponseNote: r.partner_response_note || undefined,
              buyerName: r.buyer_name || "",
              buyerEmail: r.buyer_email || "",
              buyerPhone: r.buyer_phone || "",
              amount: Number(r.amount) || 0,
              paymentMethod: r.payment_method || "mobile_money",
              paymentStatus: "paid",
              createdAt: r.created_at || new Date().toISOString(),
            });
          }
        }
      } catch {
        /* ignore */
      }
      if (active) setCards(Array.from(byId.values()));
    };
    loadCards();
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = (cardId: string) => {
    const url = `${window.location.origin}/carte/${cardId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(cardId);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleShareWhatsApp = (card: VirtualCard) => {
    const url = `${window.location.origin}/carte/${card.id}`;
    const text = encodeURIComponent(
      `Coucou ${card.recipientName} ✨, voici le lien de ton attention : ${url}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank");
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
        
        {/* EN-TÊTE */}
        <header>
          <p style={{ fontSize: 11, letterSpacing: "0.22em", textTransform: "uppercase", color: "#8f6f33" }}>Petites attentions</p>
          <h1 className="font-serif mt-1" style={{ fontSize: "clamp(2rem, 5vw, 2.75rem)", lineHeight: 1.05, color: "#1d120a" }}>
            Vœux & <span className="font-script" style={{ color: "#b8924a", fontSize: "1.15em" }}>mots doux</span>
          </h1>
        </header>

        {/* OFFRES : achat direct depuis le dashboard */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {OFFERS.map((o) => (
            <Link
              key={o.title}
              href={o.href}
              className="group relative flex sm:flex-col items-center sm:items-start gap-4 p-5 transition-all hover:-translate-y-0.5"
              style={
                o.featured
                  ? { borderRadius: 24, background: VELVET, border: "1px solid rgba(201,164,94,0.4)", boxShadow: "0 24px 44px -30px rgba(18,11,6,0.9)" }
                  : { borderRadius: 24, background: "#fff", border: "1px solid #ece2d0" }
              }
            >
              <span
                className="flex items-center justify-center shrink-0"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 99,
                  border: "1px solid rgba(184,146,74,0.5)",
                  background: o.featured ? "rgba(255,255,255,0.06)" : "#fbf7f0",
                  color: o.featured ? "#f0d999" : "#8f6f33",
                }}
              >
                <o.icon size={21} strokeWidth={1.5} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-serif" style={{ fontSize: "1.4rem", lineHeight: 1.15, color: o.featured ? "#fbf6ec" : "#1d120a" }}>
                  {o.title}
                </span>
                <span className="block mt-0.5" style={{ fontSize: 13.5, color: o.featured ? "rgba(251,246,236,0.7)" : "#8a7a66" }}>
                  {o.text}
                </span>
              </span>
              <span className="flex sm:w-full items-center justify-between gap-3 sm:mt-2">
                <span className="font-serif" style={{ fontSize: "1.25rem", color: o.featured ? "#f0d999" : "#8f6f33", fontVariantNumeric: "lining-nums" }}>
                  {o.price}
                </span>
                <span
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-transform group-hover:translate-x-0.5"
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    background: o.featured ? "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 50%, #d4af57 100%)" : "#1d120a",
                    color: o.featured ? "#1d120a" : "#f0d999",
                  }}
                >
                  Créer <ArrowRight size={13} />
                </span>
                <ArrowRight size={18} className="sm:hidden" style={{ color: o.featured ? "#f0d999" : "#8f6f33" }} />
              </span>
            </Link>
          ))}
        </div>

        {/* LISTE DES CARTES ACHETÉES */}
        {cards.length === 0 ? (
          <p className="text-center" style={{ fontSize: 13.5, color: "#8a7a66" }}>
            Vos attentions envoyées s&apos;afficheront ici.
          </p>
        ) : (
          <div className="space-y-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8f6f33]">
              Vos Attentions Envoyées ({cards.length})
            </h2>

            <div className="grid grid-cols-1 gap-3.5">
              {cards.map((card) => {
                const isCouple = card.type === "invitation_couple";
                const isMot = card.type === "mot_doux";
                const trk = parseCardTrackingNote(card.partnerResponseNote, card.partnerResponse);
                const openedStr = trk.openedAt
                  ? new Date(trk.openedAt).toLocaleString("fr-FR", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : null;

                return (
                  <div
                    key={card.id}
                    className="p-5 sm:p-6 rounded-3xl bg-white border border-[#e6d7c3] shadow-sm hover:shadow-md transition-shadow flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-7 h-7 rounded-full bg-[#faf0dc] border border-[#d9c08c] text-xs flex items-center justify-center">
                          {isCouple ? "🕯️" : isMot ? "💌" : "🌟"}
                        </span>
                        <span className="text-[10px] uppercase font-bold tracking-widest text-[#8f6f33]">
                          {card.occasionName}
                        </span>
                        {openedStr ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                            ✓ Ouvert le {openedStr}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 text-[10px] font-semibold">
                            En attente d&apos;ouverture
                          </span>
                        )}
                        {trk.reaction && (
                          <span className="px-2 py-0.5 rounded-full bg-[#faf7f2] border border-[#d9c08c] text-[#7a5e2b] text-[10px] font-bold">
                            {trk.reaction}
                          </span>
                        )}
                      </div>

                      <h3 className="font-serif text-lg text-[#1a0f07]">
                        Pour <strong>{card.recipientName}</strong> (de {card.senderName})
                      </h3>

                      <p className="text-xs text-[#554131] italic font-serif line-clamp-1 max-w-xl">
                        &quot;{card.message}&quot;
                      </p>

                      {trk.replyNote && (
                        <p className="text-xs font-serif italic text-[#1a0f07] bg-[#fbf7f0] border border-[#e4d8c4] rounded-xl px-3 py-2 max-w-xl">
                          Réponse reçue : « {trk.replyNote} »
                        </p>
                      )}

                      {isCouple && card.rendezVousDate && (
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#8f6f33] pt-1">
                          <span className="flex items-center gap-1">
                            <Calendar size={12} /> {card.rendezVousDate}
                          </span>
                          {card.rendezVousTime && (
                            <span className="flex items-center gap-1">
                              <Clock size={12} /> {card.rendezVousTime}
                            </span>
                          )}
                          {card.rendezVousPlace && (
                            <span className="flex items-center gap-1">
                              <MapPin size={12} /> {card.rendezVousPlace}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* ACTIONS */}
                    <div className="flex items-center gap-2 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-gray-100">
                      <button
                        onClick={() => handleCopy(card.id)}
                        className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        {copiedId === card.id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                        <span>{copiedId === card.id ? "Copié !" : "Copier le lien"}</span>
                      </button>

                      <button
                        onClick={() => handleShareWhatsApp(card)}
                        className="px-3 py-2 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#13893e] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Share2 size={14} />
                        <span>WhatsApp</span>
                      </button>

                      <Link
                        href={`/carte/${card.id}`}
                        target="_blank"
                        className="btn-lux px-3.5 py-2 text-xs !tracking-wider flex items-center gap-1"
                      >
                        <span>Voir</span>
                        <ExternalLink size={12} />
                      </Link>
                    </div>

                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>
  );
}

