"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Plus,
  ChevronRight,
  Calendar,
  Heart,
  Sparkles,
  Check,
  Clock,
  Copy,
  MessageCircle,
  ExternalLink,
} from "lucide-react";
import { useEvents } from "@/store/EventsContext";
import { createClient } from "@/utils/supabase/client";
import { ContactSupportButton } from "@/components/ContactSupportButton";
import { MessagesPillButton } from "@/components/messaging/DashboardMessagesButton";
import { getLocalVaultCards, type VirtualCard } from "@/lib/cartesService";
import {
  detectPersonalKind,
  extractPersonalTracking,
  parseCardTrackingNote,
  personalKindLabel,
} from "@/lib/personalCardMode";

const parseDate = (d?: string) => {
  if (!d || d === "À définir") return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00` : d);
  return Number.isNaN(date.getTime()) ? null : date;
};

const daysUntil = (d: Date) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const t = new Date(d);
  t.setHours(0, 0, 0, 0);
  return Math.round((t.getTime() - today.getTime()) / 86_400_000);
};

function fmtOpened(iso?: string | null) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleString("fr-FR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return null;
  }
}

/** Accueil du client : s'adapte automatiquement aux grands événements ET aux Vœux / Mots doux / Couple. */
export default function DashboardPage() {
  const { events, isLoaded } = useEvents();
  const [firstName, setFirstName] = useState("");
  const [cards, setCards] = useState<VirtualCard[]>([]);
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data?.user) return;
      const [{ data: profile }, { data: cardRows }] = await Promise.all([
        supabase.from("profiles").select("full_name").eq("id", data.user.id).maybeSingle(),
        supabase
          .from("cartes_virtuelles")
          .select("*")
          .eq("user_id", data.user.id)
          .eq("payment_status", "paid")
          .order("created_at", { ascending: false }),
      ]);
      const full = profile?.full_name?.trim() || data.user.user_metadata?.full_name?.trim() || "";
      setFirstName(full.split(" ")[0] || "");

      const byId = new Map<string, VirtualCard>();
      for (const c of getLocalVaultCards()) {
        if (c.paymentStatus === "paid") byId.set(c.id, c);
      }
      for (const r of cardRows || []) {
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
          paymentMethod: r.payment_method || "wave",
          paymentStatus: "paid",
          createdAt: r.created_at || new Date().toISOString(),
        });
      }
      setCards(Array.from(byId.values()));
    });
  }, []);

  const sortedEvents = useMemo(
    () =>
      [...events].sort(
        (a, b) => (parseDate(a.date)?.getTime() ?? Infinity) - (parseDate(b.date)?.getTime() ?? Infinity),
      ),
    [events],
  );

  const handleCopyCard = (cardId: string) => {
    const url = `${window.location.origin}/carte/${cardId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedCardId(cardId);
    setTimeout(() => setCopiedCardId(null), 2200);
  };

  const isEmpty = sortedEvents.length === 0 && cards.length === 0;

  return (
    <div className="max-w-3xl mx-auto w-full space-y-6 animate-in fade-in duration-300">
      <div className="flex items-end justify-between gap-3 pt-1">
        <h1 className="font-serif text-3xl sm:text-4xl text-gray-900">
          Bonjour{firstName && <span className="text-[#8f6f33]">, {firstName}</span>}
        </h1>
        <Link
          href="/dashboard/new"
          style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold hover:opacity-90 shrink-0"
        >
          <Plus size={15} />
          <span className="hidden sm:inline">Nouvelle création</span>
          <span className="sm:hidden">Créer</span>
        </Link>
      </div>

      {!isLoaded ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="bg-white rounded-3xl border border-gray-200/80 p-5 flex items-center gap-4 animate-pulse">
              <div className="w-16 h-16 rounded-2xl bg-gray-100 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-5 w-48 bg-gray-100 rounded-lg" />
                <div className="h-3.5 w-32 bg-gray-100 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : isEmpty ? (
        <div className="rounded-3xl border border-dashed border-[#b8924a]/40 bg-white/70 p-10 text-center">
          <p className="text-gray-600">Aucune création pour le moment.</p>
          <Link href="/dashboard/new" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#8f6f33]">
            <Plus size={16} /> Créer une invitation ou un vœu
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {/* ÉVÉNEMENTS & VŒUX/MOTS DOUX/COUPLE (table `events`) */}
          {sortedEvents.length > 0 && (
            <div className="space-y-3">
              {sortedEvents.map((event) => {
                const personalKind = detectPersonalKind(event);
                const isPendingPayment = String(event.status) === "pending_payment";

                if (personalKind) {
                  const trk = extractPersonalTracking((event as any).invitationContent || (event as any).invitation_content);
                  const openedStr = fmtOpened(trk.openedAt);
                  return (
                    <Link key={event.id} href={`/dashboard/events/${event.id}`} className="group block">
                      <article
                        className={`bg-white rounded-3xl border shadow-sm p-4 sm:p-5 flex items-center gap-4 hover:border-[#b8924a]/50 transition-colors ${
                          isPendingPayment ? "border-amber-300/90" : "border-gray-200/80"
                        }`}
                      >
                        <div className="shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#faf7f2] border border-[#e4d8c4] flex items-center justify-center text-[#8f6f33]">
                          {personalKind === "voeu" ? <Sparkles size={22} /> : <Heart size={22} className="fill-[#b8924a]/20" />}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#faf7f2] border border-[#eadfca] text-[#7a5e2b]">
                              {personalKindLabel(personalKind)}
                            </span>
                            {isPendingPayment && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                                Paiement en attente
                              </span>
                            )}
                          </div>
                          <h2 className="font-serif text-lg sm:text-xl text-gray-900 leading-snug truncate group-hover:text-[#8f6f33]">
                            {event.name}
                          </h2>
                          {!isPendingPayment && (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {openedStr ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                  <Check size={12} /> Ouvert le {openedStr}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-gray-500">
                                  <Clock size={12} /> En attente d&apos;ouverture
                                </span>
                              )}
                              {trk.reaction && (
                                <span className="font-semibold text-[#7a5e2b]">· {trk.reaction}</span>
                              )}
                            </div>
                          )}
                        </div>
                        <ChevronRight size={18} className="shrink-0 text-gray-300 group-hover:text-[#b8924a]" />
                      </article>
                    </Link>
                  );
                }

                const d = parseDate(event.date);
                const inDays = d ? daysUntil(d) : null;
                return (
                  <Link key={event.id} href={`/dashboard/events/${event.id}`} className="group block">
                    <article
                      className={`bg-white rounded-3xl border shadow-sm p-4 sm:p-5 flex items-center gap-4 hover:border-[#b8924a]/50 transition-colors ${
                        isPendingPayment ? "border-amber-300/90" : "border-gray-200/80"
                      }`}
                    >
                      <div className="shrink-0 w-16 h-16 rounded-2xl bg-[#f5eee1] border border-[#e4d8c4] flex flex-col items-center justify-center text-[#7a5e2b]">
                        {d ? (
                          <>
                            <span className="font-serif text-2xl leading-none">{d.getDate()}</span>
                            <span className="text-[10px] uppercase tracking-wider mt-1">
                              {d.toLocaleDateString("fr-FR", { month: "short" })}
                            </span>
                          </>
                        ) : (
                          <Calendar size={20} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-serif text-lg sm:text-xl text-gray-900 leading-snug truncate group-hover:text-[#8f6f33]">
                            {event.name}
                          </h2>
                          {isPendingPayment && (
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800 shrink-0">
                              Paiement en attente
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          <strong className="text-gray-800">{event.guests?.confirmed || 0}</strong> présent
                          {(event.guests?.confirmed || 0) > 1 ? "s" : ""}
                          {inDays !== null && inDays >= 0 && (
                            <span> · {inDays === 0 ? "Aujourd'hui" : `J-${inDays}`}</span>
                          )}
                          {inDays !== null && inDays < 0 && <span> · Terminé</span>}
                        </p>
                      </div>
                      <ChevronRight size={18} className="shrink-0 text-gray-300 group-hover:text-[#b8924a]" />
                    </article>
                  </Link>
                );
              })}
            </div>
          )}

          {/* CARTES VIRTUELLES (Vœux / Mots doux / Couple dans `cartes_virtuelles`) */}
          {cards.length > 0 && (
            <div className="space-y-3 pt-1">
              {sortedEvents.length > 0 && (
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8f6f33] px-1">
                  Mes Vœux &amp; Mots doux ({cards.length})
                </p>
              )}
              {cards.map((card) => {
                const trk = parseCardTrackingNote(card.partnerResponseNote, card.partnerResponse);
                const openedStr = fmtOpened(trk.openedAt);
                const cardUrl = typeof window !== "undefined" ? `${window.location.origin}/carte/${card.id}` : `/carte/${card.id}`;
                const typeLabel =
                  card.type === "mot_doux" ? "Mot doux" : card.type === "invitation_couple" ? "Couple" : "Vœu";
                const waText = `J'ai une petite surprise pour toi ✨\nOuvre-la ici : ${cardUrl}`;

                return (
                  <article
                    key={card.id}
                    className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="shrink-0 w-12 h-12 rounded-2xl bg-[#faf7f2] border border-[#e4d8c4] flex items-center justify-center text-[#8f6f33]">
                          {card.type === "voeu" ? <Sparkles size={20} /> : <Heart size={20} className="fill-[#b8924a]/20" />}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#faf7f2] border border-[#eadfca] text-[#7a5e2b]">
                            {typeLabel}
                          </span>
                          <h3 className="font-serif text-lg text-gray-900 leading-snug truncate">
                            Pour {card.recipientName || "votre proche"}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {openedStr ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                <Check size={12} /> Ouvert le {openedStr}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-gray-500">
                                <Clock size={12} /> En attente d&apos;ouverture
                              </span>
                            )}
                            {trk.reaction && <span className="font-semibold text-[#7a5e2b]">· {trk.reaction}</span>}
                          </div>
                        </div>
                      </div>
                    </div>

                    {trk.replyNote && (
                      <p className="text-xs italic font-serif text-gray-800 bg-[#fbf7f0] border border-[#eadfca] rounded-xl px-3.5 py-2.5">
                        « {trk.replyNote} »
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold"
                      >
                        <MessageCircle size={13} /> WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyCard(card.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#faf7f2] border border-[#eadfca] text-[#2b1f14] text-xs font-bold cursor-pointer"
                      >
                        {copiedCardId === card.id ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        {copiedCardId === card.id ? "Copié ✓" : "Copier"}
                      </button>
                      <a
                        href={`/carte/${card.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold ml-auto"
                      >
                        Voir <ExternalLink size={12} />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2 pb-4">
        <MessagesPillButton href="/dashboard/messages" label="Ma messagerie" />
        <ContactSupportButton
          audience="client"
          label="Contacter le support"
          fullWidth={false}
          className="!gap-2 px-5 py-2.5 rounded-full border border-gray-200 bg-white hover:!bg-white hover:!text-black hover:border-[#b8924a]/50"
        />
      </div>
    </div>
  );
}
