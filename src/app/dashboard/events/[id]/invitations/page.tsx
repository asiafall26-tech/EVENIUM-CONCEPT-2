"use client";

import {
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Filter,
  Heart,
  Mail,
  MessageCircle,
  MessageCircleHeart,
  Search,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Suspense, use, useEffect, useMemo, useState } from "react";
import { notFound, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEvents } from "@/store/EventsContext";
import { markRsvpSeen } from "@/store/BadgeStore";
import { createClient } from "@/utils/supabase/client";
import {
  generateAccompanimentMessage,
  resolveCatalogModelName,
  sanitizeEventNameForMessage,
} from "@/lib/accompanimentMessages";
import { exportGuestsToExcel, extractGroupAndWish } from "@/lib/guestImportUtils";
import { deleteGuestAction, updateGuestStatusAction } from "@/app/actions/guestsImport";
import { getWishRepliesAction } from "@/app/actions/wishReplies";
import AddGuestsModal from "@/components/dashboard/AddGuestsModal";
import WishReplyModal, { type WishReplyGuest } from "@/components/dashboard/WishReplyModal";
import RsvpThanksCard from "@/components/dashboard/RsvpThanksCard";

type PageTab = "guests" | "messages" | "thanks";
type GuestFilter = "Tous" | "Présents" | "En attente" | "À envoyer" | "Absents";
type CollectiveTone = "chaleureux" | "benediction" | "court";

interface GuestRow {
  id: string;
  nom: string;
  telephone?: string | null;
  email?: string | null;
  statut_rsvp?: string | null;
  message?: string | null;
  reply?: string;
  repliedAt?: string;
  channel?: string;
  nombre_accompagnants?: number;
  created_at?: string;
}

const isConfirmed = (status?: string | null) => status === "Confirmé";
const isDeclined = (status?: string | null) => status === "Refusé" || status === "Décliné";
const isNotSent = (status?: string | null) => !status || status === "Non envoyé";
const isPending = (status?: string | null) => !isConfirmed(status) && !isDeclined(status);

function formatEventDate(dateStr?: string) {
  if (!dateStr || dateStr === "À définir") return "";
  try {
    const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00` : dateStr);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    }
  } catch {}
  return dateStr;
}

function buildCollectiveThanks(eventName: string, tone: CollectiveTone): string {
  const signature = eventName || "Notre événement";
  if (tone === "benediction") {
    return `Assalamou Aleykoum / Bonjour à toutes et à tous 🤍\n\nMerci infiniment pour vos prières, vos magnifiques vœux et votre présence à l'occasion de « ${signature} ». Qu'Allah vous bénisse abondamment et vous le rende au centuple.\n\nAvec toute notre gratitude,\n${signature} 🤲✨`;
  }
  if (tone === "court") {
    return `Un immense merci à vous tous pour vos beaux vœux et votre amour pour « ${signature} » 🤍 Vos mots nous ont profondément touchés !`;
  }
  return `Chers parents, chers amis 🤍\n\nUn immense merci du fond du cœur pour tous vos magnifiques vœux, vos pensées et votre présence à « ${signature} ».\n\nChaque message nous a profondément touchés et a rendu ce moment encore plus inoubliable.\n\nAvec toute notre affection,\n${signature} ✨`;
}

function InvitationsDashboardInner({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const { events, isLoaded, refreshEvents } = useEvents();
  const supabase = useMemo(() => createClient(), []);

  const eventFromContext = events.find((e) => e.id === id);
  const [directEvent, setDirectEvent] = useState<any>(null);
  const [loadingDirect, setLoadingDirect] = useState(!eventFromContext);
  const [notFoundTriggered, setNotFoundTriggered] = useState(false);

  const event = eventFromContext || directEvent;

  // Onglet actif synchronisé avec ?tab=... ou #livredor / #messages / #remerciements
  const [activeTab, setActiveTab] = useState<PageTab>(() => {
    const t = searchParams.get("tab");
    if (t === "messages" || t === "thanks") return t;
    return "guests";
  });

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "messages" || t === "thanks" || t === "guests") {
      setActiveTab(t);
      return;
    }
    if (typeof window !== "undefined") {
      const h = window.location.hash;
      if (h === "#livredor" || h === "#messages") setActiveTab("messages");
      else if (h === "#remerciements" || h === "#thanks") setActiveTab("thanks");
    }
  }, [searchParams]);

  // Chargement direct de l'événement si absent du contexte (ex. juste après achat)
  useEffect(() => {
    if (eventFromContext) {
      setLoadingDirect(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        let { data } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
        if (!data) {
          const { data: auth } = await supabase.auth.getUser();
          if (auth?.user) ({ data } = await supabase.from("events").select("*").eq("id", id).maybeSingle());
        }
        if (cancelled) return;
        if (data) {
          setDirectEvent({
            id: data.id,
            name: data.name,
            type: data.type,
            date: data.date || "À définir",
            time: data.time || "À définir",
            location: data.location || "À définir",
            format: data.format,
            invitationModelId: data.invitation_model_id,
          });
          refreshEvents();
        } else if (isLoaded) {
          setNotFoundTriggered(true);
        }
      } catch {
        if (!cancelled && isLoaded) setNotFoundTriggered(true);
      } finally {
        if (!cancelled) setLoadingDirect(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, eventFromContext, isLoaded, supabase, refreshEvents]);

  // Liste des invités
  const [guestsList, setGuestsList] = useState<GuestRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<GuestFilter>("Tous");
  const [copiedPersonalLinkId, setCopiedPersonalLinkId] = useState<string | null>(null);

  // Remerciement collectif unifié (onglet Vœux)
  const [collectiveTone, setCollectiveTone] = useState<CollectiveTone>("chaleureux");
  const [collectiveText, setCollectiveText] = useState("");
  const [copiedCollective, setCopiedCollective] = useState(false);

  // Modales
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isWishReplyModalOpen, setIsWishReplyModalOpen] = useState(false);
  const [selectedWishGuest, setSelectedWishGuest] = useState<WishReplyGuest | null>(null);

  useEffect(() => {
    if (event?.name && !collectiveText) {
      setCollectiveText(buildCollectiveThanks(event.name, collectiveTone));
    }
  }, [event?.name, collectiveTone, collectiveText]);

  const fetchGuestsData = () => {
    Promise.all([
      supabase
        .from("guests")
        .select("id, nom, telephone, email, statut_rsvp, message, nombre_accompagnants, created_at")
        .eq("event_id", id)
        .order("created_at", { ascending: false }),
      getWishRepliesAction(id),
    ]).then(([{ data }, repliesMap]) => {
      if (data) {
        const enriched: GuestRow[] = data.map((g: any) => ({
          ...g,
          nombre_accompagnants: Number(g.nombre_accompagnants || 0),
          reply: repliesMap[g.id]?.reply || "",
          repliedAt: repliesMap[g.id]?.repliedAt || "",
          channel: repliesMap[g.id]?.channel || "whatsapp",
        }));
        setGuestsList(enriched);
      }
      markRsvpSeen(id);
    });
  };

  useEffect(() => {
    fetchGuestsData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Statistiques simples et cohérentes
  const stats = useMemo(() => {
    let confirmed = 0;
    let declined = 0;
    let notSent = 0;
    let totalAccompagnants = 0;

    guestsList.forEach((g) => {
      if (isConfirmed(g.statut_rsvp)) {
        confirmed++;
        totalAccompagnants += Number(g.nombre_accompagnants || 0);
      } else if (isDeclined(g.statut_rsvp)) {
        declined++;
      } else if (isNotSent(g.statut_rsvp)) {
        notSent++;
      }
    });

    const pendingAll = guestsList.length - confirmed - declined;
    return {
      total: guestsList.length,
      confirmed,
      confirmedPersons: confirmed + totalAccompagnants,
      totalAccompagnants,
      declined,
      notSent,
      pendingAll,
    };
  }, [guestsList]);

  // Vrais vœux laissés par les invités (nettoyés des anciens tags techniques "[Groupe: ...]")
  const guestsWithMessages = useMemo(() => {
    return guestsList
      .map((g) => ({ ...g, wish: extractGroupAndWish(g.message).wish }))
      .filter((g) => g.wish.length > 0);
  }, [guestsList]);

  // Invités filtrés
  const filteredGuests = useMemo(() => {
    return guestsList.filter((g) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const match =
          g.nom?.toLowerCase().includes(q) ||
          g.telephone?.toLowerCase().includes(q) ||
          g.email?.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (statusFilter === "Présents") return isConfirmed(g.statut_rsvp);
      if (statusFilter === "Absents") return isDeclined(g.statut_rsvp);
      if (statusFilter === "En attente") return isPending(g.statut_rsvp);
      if (statusFilter === "À envoyer") return isNotSent(g.statut_rsvp);
      return true;
    });
  }, [guestsList, searchQuery, statusFilter]);

  /* ---------- Actions invités ---------- */
  const handleUpdateStatus = async (guestId: string, newStatus: string) => {
    setGuestsList((prev) => prev.map((g) => (g.id === guestId ? { ...g, statut_rsvp: newStatus } : g)));
    await updateGuestStatusAction(guestId, id, newStatus);
  };

  const handleDeleteGuest = async (guestId: string) => {
    if (!confirm("Voulez-vous retirer cet invité de la liste ?")) return;
    setGuestsList((prev) => prev.filter((g) => g.id !== guestId));
    await deleteGuestAction(guestId, id);
  };

  const personalInviteUrl = (guestId: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://evenium.com";
    return `${origin}/invite/${event.id}?guest=${guestId}`;
  };

  const buildGuestWhatsAppUrl = (guest: GuestRow) => {
    const text = generateAccompanimentMessage({
      modelId: event.invitationModelId,
      modelName: resolveCatalogModelName(event.invitationModelId),
      serviceType: event.format,
      eventType: event.type,
      eventName: event.name,
      guestName: guest.nom,
      dateFormatted: formatEventDate(event.date),
      time: event.time && event.time !== "À définir" ? event.time : undefined,
      location: event.location && event.location !== "À définir" ? event.location : undefined,
      link: personalInviteUrl(guest.id),
    });
    const rawDigits = (guest.telephone || "").replace(/\D/g, "");
    const phone =
      rawDigits.length === 9 && /^(70|75|76|77|78)/.test(rawDigits)
        ? `221${rawDigits}`
        : rawDigits;
    return phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const buildGuestSmsUrl = (guest: GuestRow) => {
    const cleanPhone = (guest.telephone || "").replace(/\D/g, "");
    const text = generateAccompanimentMessage({
      modelId: event.invitationModelId,
      modelName: resolveCatalogModelName(event.invitationModelId),
      serviceType: event.format,
      eventType: event.type,
      eventName: event.name,
      guestName: guest.nom,
      dateFormatted: formatEventDate(event.date),
      time: event.time && event.time !== "À définir" ? event.time : undefined,
      location: event.location && event.location !== "À définir" ? event.location : undefined,
      link: personalInviteUrl(guest.id),
    });
    return cleanPhone ? `sms:${cleanPhone}?&body=${encodeURIComponent(text)}` : `sms:?&body=${encodeURIComponent(text)}`;
  };

  const buildGuestEmailUrl = (guest: GuestRow) => {
    const safeName = sanitizeEventNameForMessage(
      event?.name,
      resolveCatalogModelName(event?.invitationModelId),
      event?.invitationModelId,
    );
    const subject = safeName ? `Invitation personnelle · ${safeName}` : "Invitation personnelle";
    const body = generateAccompanimentMessage({
      modelId: event.invitationModelId,
      modelName: resolveCatalogModelName(event.invitationModelId),
      serviceType: event.format,
      eventType: event.type,
      eventName: event.name,
      guestName: guest.nom,
      dateFormatted: formatEventDate(event.date),
      time: event.time && event.time !== "À définir" ? event.time : undefined,
      location: event.location && event.location !== "À définir" ? event.location : undefined,
      link: personalInviteUrl(guest.id),
    });
    return `mailto:${guest.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const markSentIfNeeded = (guest: GuestRow) => {
    if (isNotSent(guest.statut_rsvp)) {
      void handleUpdateStatus(guest.id, "Envoyé");
    }
  };

  const handleCopyPersonalLink = (guestId: string) => {
    navigator.clipboard?.writeText(personalInviteUrl(guestId)).catch(() => {});
    setCopiedPersonalLinkId(guestId);
    setTimeout(() => setCopiedPersonalLinkId(null), 2200);
  };

  const handleSelectCollectiveTone = (tone: CollectiveTone) => {
    setCollectiveTone(tone);
    setCollectiveText(buildCollectiveThanks(event?.name || "Notre événement", tone));
  };

  const handleCopyCollective = () => {
    if (!collectiveText.trim()) return;
    navigator.clipboard?.writeText(collectiveText.trim()).catch(() => {});
    setCopiedCollective(true);
    setTimeout(() => setCopiedCollective(false), 2200);
  };

  const openWishReplyModal = (guest: GuestRow & { wish?: string }) => {
    const cleanWish = guest.wish ?? extractGroupAndWish(guest.message).wish;
    setSelectedWishGuest({
      id: guest.id,
      name: guest.nom,
      phone: guest.telephone || undefined,
      email: guest.email || undefined,
      message: cleanWish,
      status: guest.statut_rsvp || undefined,
      reply: guest.reply,
      repliedAt: guest.repliedAt,
      channel: guest.channel,
    });
    setIsWishReplyModalOpen(true);
  };

  const handleWishReplySaved = (guestId: string, reply: string, repliedAt: string, channel: string) => {
    setGuestsList((prev) => prev.map((g) => (g.id === guestId ? { ...g, reply, repliedAt, channel } : g)));
  };

  const toggleStatusFilter = (target: GuestFilter) => {
    setStatusFilter((prev) => (prev === target ? "Tous" : target));
  };

  const statusSelectStyle = (status?: string | null) =>
    isConfirmed(status)
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : isDeclined(status)
      ? "bg-rose-50 text-rose-800 border-rose-200"
      : status === "Ouvert"
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : status === "Envoyé"
      ? "bg-blue-50 text-blue-800 border-blue-200"
      : "bg-gray-100 text-gray-700 border-gray-200";

  if (loadingDirect && !event) {
    return (
      <div className="flex h-[60vh] w-full flex-col items-center justify-center gap-3 text-[#8f6f33]">
        <div className="w-9 h-9 border-2 border-[#b8924a] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-medium text-gray-500">Chargement du suivi...</p>
      </div>
    );
  }
  if (notFoundTriggered || (!event && !loadingDirect && isLoaded)) return notFound();
  if (!event) return null;

  const collectiveWhatsAppHref = `https://wa.me/?text=${encodeURIComponent(collectiveText.trim())}`;

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5 pb-12 animate-in fade-in duration-200">
      {/* En-tête épuré */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/dashboard/events/${event.id}`}
            className="text-[11px] uppercase tracking-[0.22em] text-[#8f6f33] hover:underline block truncate"
          >
            ← {event.name}
          </Link>
          <h1 className="font-serif text-2xl sm:text-4xl text-gray-900 mt-1">Invités &amp; Réponses</h1>
        </div>

        {/* 2 actions claires uniquement */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-[#f0d999] text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <UserPlus size={14} />
            <span>Ajouter des invités</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportGuestsToExcel(
                statusFilter === "Tous" && !searchQuery.trim() ? guestsList : filteredGuests,
                statusFilter === "Tous" ? event.name || "Evenium" : `${event.name || "Evenium"}_${statusFilter}`,
                id
              )
            }
            disabled={filteredGuests.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold border border-gray-200 transition-colors disabled:opacity-40 cursor-pointer"
            title={statusFilter === "Tous" ? "Exporter toute la liste en Excel" : `Exporter les ${statusFilter.toLowerCase()} en Excel`}
          >
            <FileSpreadsheet size={14} className="text-emerald-700" />
            <span className="hidden sm:inline">Exporter</span>
          </button>
        </div>
      </div>

      {/* 3 onglets courts sur 1 seule ligne */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-gray-100/90 border border-gray-200/70">
        <button
          type="button"
          onClick={() => setActiveTab("guests")}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === "guests" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <Users size={14} className={`shrink-0 ${activeTab === "guests" ? "text-[#8f6f33]" : ""}`} />
          <span>Invités</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 tabular-nums">
            {stats.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("messages")}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === "messages" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <Heart size={14} className={`shrink-0 ${activeTab === "messages" ? "text-[#8f6f33]" : ""}`} />
          <span>Vœux</span>
          {guestsWithMessages.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#b8924a]/15 text-[#8f6f33] tabular-nums">
              {guestsWithMessages.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("thanks")}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === "thanks" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <MessageCircleHeart size={14} className={`shrink-0 ${activeTab === "thanks" ? "text-[#8f6f33]" : ""}`} />
          <span>Merci auto</span>
        </button>
      </div>

      {/* ==================== ONGLET 1 : INVITÉS ==================== */}
      {activeTab === "guests" && (
        <section id="rsvps" className="space-y-4">
          {/* 3 compteurs compacts qui servent directement de filtres */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <button
              type="button"
              onClick={() => toggleStatusFilter("Présents")}
              className={`py-3.5 px-2 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === "Présents"
                  ? "bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200"
                  : "bg-white border-gray-200/80 hover:border-emerald-300"
              }`}
            >
              <span className="font-sans font-extrabold text-2xl sm:text-3xl tabular-nums text-emerald-700 block leading-none">
                {stats.confirmedPersons}
              </span>
              <span className="text-[11px] font-semibold text-gray-700 block mt-1.5">Présents</span>
              {stats.totalAccompagnants > 0 && (
                <span className="text-[10px] text-emerald-700/80 block mt-0.5">
                  {stats.confirmed} + {stats.totalAccompagnants} acc.
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => toggleStatusFilter("En attente")}
              className={`py-3.5 px-2 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === "En attente" || statusFilter === "À envoyer"
                  ? "bg-amber-50 border-amber-500 ring-2 ring-amber-200"
                  : "bg-white border-gray-200/80 hover:border-amber-300"
              }`}
            >
              <span className="font-sans font-extrabold text-2xl sm:text-3xl tabular-nums text-amber-700 block leading-none">
                {stats.pendingAll}
              </span>
              <span className="text-[11px] font-semibold text-gray-700 block mt-1.5">En attente</span>
              {stats.notSent > 0 && (
                <span className="text-[10px] text-amber-700/80 block mt-0.5">dont {stats.notSent} à envoyer</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => toggleStatusFilter("Absents")}
              className={`py-3.5 px-2 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === "Absents"
                  ? "bg-rose-50 border-rose-500 ring-2 ring-rose-200"
                  : "bg-white border-gray-200/80 hover:border-rose-300"
              }`}
            >
              <span className="font-sans font-extrabold text-2xl sm:text-3xl tabular-nums text-rose-700 block leading-none">
                {stats.declined}
              </span>
              <span className="text-[11px] font-semibold text-gray-700 block mt-1.5">Absents</span>
            </button>
          </div>

          {/* Recherche + Filtre global par réponse (Présents / Absents / En attente / À envoyer) */}
          {guestsList.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-white focus-within:ring-2 focus-within:ring-[#b8924a]/30">
                  <Search size={15} className="text-gray-400 shrink-0" />
                  <input
                    type="text"
                    placeholder="Rechercher un invité..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-transparent text-xs sm:text-sm text-gray-800 placeholder-gray-400 outline-none"
                  />
                </div>

                <div className="sm:w-64 shrink-0 flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border border-gray-200 bg-white focus-within:ring-2 focus-within:ring-[#b8924a]/30">
                  <Filter size={14} className="text-[#8f6f33] shrink-0" />
                  <select
                    aria-label="Filtrer par réponse"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as GuestFilter)}
                    className="w-full bg-transparent text-xs sm:text-sm font-semibold text-gray-800 outline-none cursor-pointer"
                  >
                    <option value="Tous">Tous les invités ({stats.total})</option>
                    <option value="Présents">✓ Seront présents ({stats.confirmed})</option>
                    <option value="Absents">✕ Ne pourront pas venir ({stats.declined})</option>
                    <option value="En attente">⏳ En attente de réponse ({stats.pendingAll})</option>
                    <option value="À envoyer">⚪ Pas encore envoyé ({stats.notSent})</option>
                  </select>
                </div>
              </div>

              {(statusFilter !== "Tous" || searchQuery.trim()) && (
                <div className="flex items-center justify-between gap-2 px-1 text-xs text-gray-600">
                  <span>
                    <strong className="text-gray-900">{filteredGuests.length}</strong> invité
                    {filteredGuests.length > 1 ? "s" : ""} affiché{filteredGuests.length > 1 ? "s" : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("Tous");
                      setSearchQuery("");
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-[#8f6f33] hover:underline cursor-pointer"
                  >
                    <X size={12} /> Tout afficher
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Liste des invités : Cartes aérées sur mobile / Tableau épuré sur ordinateur */}
          {filteredGuests.length > 0 ? (
            <>
              {/* VUE TÉLÉPHONE : 1 carte aérée par invité, zéro scroll horizontal */}
              <div className="space-y-3 md:hidden">
                {filteredGuests.map((g) => {
                  const { wish } = extractGroupAndWish(g.message);
                  const totalPlaces = 1 + (Number(g.nombre_accompagnants) || 0);
                  const isCopied = copiedPersonalLinkId === g.id;

                  return (
                    <article
                      key={g.id}
                      className="bg-white rounded-3xl border border-gray-200/80 shadow-xs p-4 space-y-3"
                    >
                      {/* Ligne 1 : Nom + Statut */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center font-bold text-sm shrink-0">
                            {g.nom.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-gray-900 truncate">{g.nom}</p>
                            <p className="text-[11px] text-gray-500">
                              {totalPlaces > 1 ? `${totalPlaces} personnes` : "1 personne"}
                              {g.created_at &&
                                ` · ${new Date(g.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`}
                            </p>
                          </div>
                        </div>

                        <select
                          aria-label={`Statut de ${g.nom}`}
                          value={g.statut_rsvp === "Décliné" ? "Refusé" : g.statut_rsvp || "Non envoyé"}
                          onChange={(e) => handleUpdateStatus(g.id, e.target.value)}
                          className={`text-[11px] font-bold px-2.5 py-1.5 rounded-full border shrink-0 focus:outline-none ${statusSelectStyle(
                            g.statut_rsvp
                          )}`}
                        >
                          <option value="Non envoyé">⚪ À envoyer</option>
                          <option value="Envoyé">✉️ Envoyé</option>
                          <option value="Ouvert">👀 Ouvert</option>
                          <option value="Confirmé">✓ Présent</option>
                          <option value="Refusé">✕ Absent</option>
                        </select>
                      </div>

                      {/* Ligne 2 : Coordonnées */}
                      {(g.telephone || g.email) && (
                        <div className="text-xs text-gray-600 space-y-0.5 pl-11">
                          {g.telephone && <p className="font-mono text-gray-800">{g.telephone}</p>}
                          {g.email && <p className="text-gray-500 truncate">{g.email}</p>}
                        </div>
                      )}

                      {/* Ligne 3 (optionnelle) : Vœu laissé */}
                      {wish && (
                        <button
                          type="button"
                          onClick={() => openWishReplyModal({ ...g, wish })}
                          className="w-full text-left px-3 py-2 rounded-2xl bg-[#fbf7f0] border border-[#b8924a]/25 text-xs text-[#6f5524] flex items-center justify-between gap-2"
                        >
                          <span className="truncate italic font-serif">💌 « {wish} »</span>
                          <span className="text-[10px] font-bold uppercase shrink-0 text-[#8f6f33]">
                            {g.reply ? "Répondu" : "Voir"}
                          </span>
                        </button>
                      )}

                      {/* Ligne 4 : Actions confortables (liens natifs iOS-friendly) */}
                      <div className="pt-2.5 border-t border-gray-100 flex items-center gap-1.5">
                        {g.telephone && (
                          <a
                            href={buildGuestWhatsAppUrl(g)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markSentIfNeeded(g)}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-[#25D366]/12 text-[#128C7E] text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <MessageCircle size={14} />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        {g.telephone && (
                          <a
                            href={buildGuestSmsUrl(g)}
                            onClick={() => markSentIfNeeded(g)}
                            className="py-2 px-3 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold flex items-center justify-center gap-1"
                            title="SMS"
                          >
                            <Smartphone size={14} />
                          </a>
                        )}
                        {g.email && (
                          <a
                            href={buildGuestEmailUrl(g)}
                            onClick={() => markSentIfNeeded(g)}
                            className="py-2 px-3 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold flex items-center justify-center gap-1"
                            title="Email"
                          >
                            <Mail size={14} />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyPersonalLink(g.id)}
                          className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 ${
                            isCopied ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-700"
                          }`}
                          title="Copier le lien personnel"
                        >
                          {isCopied ? <Check size={14} /> : <Copy size={14} />}
                          {!g.telephone && <span>{isCopied ? "Copié" : "Lien"}</span>}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGuest(g.id)}
                          className="py-2 px-2.5 rounded-xl text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Retirer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* VUE ORDINATEUR : Tableau propre 5 colonnes (sans Groupe) */}
              <div className="hidden md:block bg-white border border-gray-200/80 rounded-3xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fbf7f0] text-gray-600 uppercase text-[10px] tracking-wider border-b border-[#b8924a]/20">
                    <tr>
                      <th className="px-5 py-3.5 font-bold">Invité</th>
                      <th className="px-4 py-3.5 font-bold">Contact</th>
                      <th className="px-4 py-3.5 font-bold text-center">Statut</th>
                      <th className="px-4 py-3.5 font-bold text-center">Places</th>
                      <th className="px-5 py-3.5 font-bold text-right">Envoyer / Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredGuests.map((g) => {
                      const { wish } = extractGroupAndWish(g.message);
                      const totalPlaces = 1 + (Number(g.nombre_accompagnants) || 0);
                      const isCopied = copiedPersonalLinkId === g.id;

                      return (
                        <tr key={g.id} className="hover:bg-amber-50/20 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center font-bold text-xs shrink-0">
                                {g.nom.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <span className="font-semibold text-gray-900 block truncate">{g.nom}</span>
                                <div className="flex items-center gap-2 mt-0.5">
                                  {g.created_at && (
                                    <span className="text-[10px] text-gray-400 font-mono">
                                      {new Date(g.created_at).toLocaleDateString("fr-FR", {
                                        day: "numeric",
                                        month: "short",
                                      })}
                                    </span>
                                  )}
                                  {wish && (
                                    <button
                                      type="button"
                                      onClick={() => openWishReplyModal({ ...g, wish })}
                                      className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#fbf7f0] text-[#8f6f33] hover:bg-amber-100 cursor-pointer"
                                      title={`Vœu : « ${wish} »`}
                                    >
                                      💌 Vœu reçu
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            {g.telephone && <p className="text-gray-800 font-mono text-[11px] font-medium">{g.telephone}</p>}
                            {g.email && <p className="text-gray-400 text-[11px] truncate max-w-[190px]">{g.email}</p>}
                            {!g.telephone && !g.email && <span className="text-gray-300 italic">Non renseigné</span>}
                          </td>

                          <td className="px-4 py-3.5 text-center">
                            <select
                              value={g.statut_rsvp === "Décliné" ? "Refusé" : g.statut_rsvp || "Non envoyé"}
                              onChange={(e) => handleUpdateStatus(g.id, e.target.value)}
                              className={`text-xs font-bold px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none ${statusSelectStyle(
                                g.statut_rsvp
                              )}`}
                            >
                              <option value="Non envoyé">⚪ À envoyer</option>
                              <option value="Envoyé">✉️ Envoyé</option>
                              <option value="Ouvert">👀 Ouvert</option>
                              <option value="Confirmé">✓ Présent</option>
                              <option value="Refusé">✕ Absent</option>
                            </select>
                          </td>

                          <td className="px-4 py-3.5 text-center text-gray-700 font-semibold whitespace-nowrap">
                            {totalPlaces > 1 ? `${totalPlaces} (+${g.nombre_accompagnants})` : "1"}
                          </td>

                          <td className="px-5 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {g.telephone && (
                                <a
                                  href={buildGuestWhatsAppUrl(g)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => markSentIfNeeded(g)}
                                  className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors"
                                  title="Envoyer sur WhatsApp"
                                >
                                  <MessageCircle size={15} />
                                </a>
                              )}
                              {g.telephone && (
                                <a
                                  href={buildGuestSmsUrl(g)}
                                  onClick={() => markSentIfNeeded(g)}
                                  className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors"
                                  title="Envoyer par SMS"
                                >
                                  <Smartphone size={15} />
                                </a>
                              )}
                              {g.email && (
                                <a
                                  href={buildGuestEmailUrl(g)}
                                  onClick={() => markSentIfNeeded(g)}
                                  className="p-1.5 rounded-lg text-[#b8924a] hover:bg-amber-50 transition-colors"
                                  title="Envoyer par email"
                                >
                                  <Mail size={15} />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopyPersonalLink(g.id)}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  isCopied ? "text-emerald-600 bg-emerald-50" : "text-gray-500 hover:bg-gray-100"
                                }`}
                                title={isCopied ? "Lien copié !" : "Copier son lien personnel"}
                              >
                                {isCopied ? <Check size={15} /> : <Copy size={15} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteGuest(g.id)}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Retirer cet invité"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="bg-white rounded-3xl border border-gray-200/80 p-10 text-center space-y-2">
              <Users size={28} className="mx-auto text-gray-300" />
              <p className="text-sm font-semibold text-gray-800">Aucun invité à afficher</p>
              <p className="text-xs text-gray-500">
                {searchQuery || statusFilter !== "Tous"
                  ? "Modifiez votre recherche ou réinitialisez le filtre."
                  : "Ajoutez vos premiers invités depuis votre répertoire, Excel ou manuellement."}
              </p>
              {!searchQuery && statusFilter === "Tous" && (
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black text-[#f0d999] text-xs font-bold cursor-pointer"
                >
                  <UserPlus size={14} /> Ajouter des invités
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* ==================== ONGLET 2 : VŒUX & REMERCIEMENT UNIFIÉ ==================== */}
      {activeTab === "messages" && (
        <div id="livredor" className="space-y-5">
          {/* Bloc 1 : Remercier tout le monde en 1 seul envoi */}
          <section className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-4 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-serif text-xl sm:text-2xl text-gray-900">Remercier tout le monde en 1 envoi</h2>
              <p className="text-xs text-gray-500">
                Un seul message prêt à partager sur votre groupe WhatsApp, liste de diffusion ou statut, sans répondre un par un.
              </p>
            </div>

            {/* 3 tons en 1 clic */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: "chaleureux", label: "🤍 Chaleureux" },
                  { id: "benediction", label: "🤲 Bénédiction" },
                  { id: "court", label: "✨ Court" },
                ] as { id: CollectiveTone; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectCollectiveTone(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    collectiveTone === t.id
                      ? "bg-neutral-900 text-[#f0d999] border-neutral-900"
                      : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <textarea
              rows={5}
              value={collectiveText}
              onChange={(e) => setCollectiveText(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-[#fbf9f5] border border-gray-200 text-xs sm:text-sm text-gray-800 leading-relaxed focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={collectiveText.trim() ? collectiveWhatsAppHref : undefined}
                target="_blank"
                rel="noopener noreferrer"
                className={`py-3 px-4 rounded-2xl bg-[#25D366] hover:bg-[#20ba5a] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-colors ${
                  !collectiveText.trim() ? "opacity-50 pointer-events-none" : ""
                }`}
              >
                <MessageCircle size={17} />
                <span>Partager sur WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={handleCopyCollective}
                disabled={!collectiveText.trim()}
                className={`py-3 px-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  copiedCollective
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white hover:bg-gray-50 text-gray-800 border-gray-200"
                }`}
              >
                {copiedCollective ? <Check size={16} /> : <Copy size={16} />}
                <span>{copiedCollective ? "Texte copié !" : "Copier le texte"}</span>
              </button>
            </div>
          </section>

          {/* Bloc 2 : Livre d'or des vœux reçus */}
          <section className="bg-gradient-to-br from-[#1c1209] via-[#24170d] to-[#140b06] text-[#f7eedc] rounded-3xl border border-[#c9a45e]/40 shadow-xl p-5 sm:p-7 relative overflow-hidden space-y-4">
            <div className="absolute top-0 right-0 w-72 h-72 bg-gradient-to-br from-[#c9a45e]/15 to-transparent rounded-full blur-2xl pointer-events-none" />

            <div className="border-b border-white/10 pb-3 relative z-10">
              <h2 className="font-serif text-xl sm:text-2xl text-white">
                Livre d&apos;or {guestsWithMessages.length > 0 ? `(${guestsWithMessages.length})` : ""}
              </h2>
              <p className="text-xs text-[#d9c08c]/80 mt-0.5">
                Tous les vœux et petits mots laissés par vos convives.
              </p>
            </div>

            {guestsWithMessages.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 relative z-10">
                {guestsWithMessages.map((g) => (
                  <div
                    key={g.id}
                    className="bg-black/40 border border-[#c9a45e]/30 rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-sm text-white truncate">{g.nom}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              isConfirmed(g.statut_rsvp)
                                ? "bg-emerald-500/20 text-emerald-300"
                                : isDeclined(g.statut_rsvp)
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-white/10 text-gray-300"
                            }`}
                          >
                            {isConfirmed(g.statut_rsvp) ? "Présent" : isDeclined(g.statut_rsvp) ? "Absent" : "En attente"}
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-400 font-mono shrink-0">
                          {g.created_at
                            ? new Date(g.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })
                            : ""}
                        </span>
                      </div>

                      <p className="font-serif italic text-sm text-[#f5dfaa] leading-relaxed bg-[#140c06]/60 p-3 rounded-xl border border-[#c9a45e]/20">
                        « {g.wish} »
                      </p>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                      {g.reply ? (
                        <span className="text-[11px] text-emerald-400 font-medium inline-flex items-center gap-1">
                          <CheckCircle2 size={12} /> Répondu en privé
                        </span>
                      ) : (
                        <span className="text-[11px] text-gray-400">Optionnel</span>
                      )}
                      <button
                        type="button"
                        onClick={() => openWishReplyModal(g)}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#f5dfaa] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <MessageCircle size={12} />
                        <span>{g.reply ? "Voir réponse" : "Répondre en privé"}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-black/30 border border-[#c9a45e]/20 rounded-2xl p-8 text-center max-w-lg mx-auto relative z-10">
                <span className="text-2xl mb-2 block">💌</span>
                <p className="text-sm font-semibold text-[#f5dfaa] mb-1">Aucun vœu reçu pour le moment</p>
                <p className="text-xs text-gray-300 leading-relaxed">
                  Dès qu&apos;un invité confirme sa présence et laisse un petit mot, il apparaîtra ici.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== ONGLET 3 : MERCI AUTO ==================== */}
      {activeTab === "thanks" && <RsvpThanksCard eventId={id} />}

      {/* Modale unifiée d'ajout / import d'invités */}
      <AddGuestsModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        eventId={id}
        existingGuests={guestsList}
        onAdded={fetchGuestsData}
      />

      {/* Modale de réponse privée (corrigée pour iOS Safari) */}
      <WishReplyModal
        isOpen={isWishReplyModalOpen}
        onClose={() => setIsWishReplyModalOpen(false)}
        guest={selectedWishGuest}
        event={{ id, name: event.name, type: event.type }}
        onReplySaved={handleWishReplySaved}
      />
    </div>
  );
}

export default function InvitationsDashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense
      fallback={
        <div className="flex h-[60vh] w-full items-center justify-center">
          <div className="w-9 h-9 border-2 border-[#b8924a] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <InvitationsDashboardInner id={id} />
    </Suspense>
  );
}
