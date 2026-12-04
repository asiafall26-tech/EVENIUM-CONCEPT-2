"use client";

import {
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Heart,
  Layers,
  Mail,
  MessageCircle,
  MessageCircleHeart,
  Search,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Suspense, use, useEffect, useMemo, useState } from "react";
import { notFound, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEvents } from "@/store/EventsContext";
import { markRsvpSeen } from "@/store/BadgeStore";
import { createClient } from "@/utils/supabase/client";
import { generateAccompanimentMessage } from "@/lib/accompanimentMessages";
import { exportGuestsToExcel, extractGroupAndWish } from "@/lib/guestImportUtils";
import { deleteGuestAction, updateGuestStatusAction } from "@/app/actions/guestsImport";
import { getWishRepliesAction } from "@/app/actions/wishReplies";
import AddGuestsModal from "@/components/dashboard/AddGuestsModal";
import WishReplyModal, { type WishReplyGuest } from "@/components/dashboard/WishReplyModal";
import RsvpThanksCard from "@/components/dashboard/RsvpThanksCard";

type PageTab = "guests" | "messages" | "thanks";
type GuestFilter = "Tous" | "À envoyer" | "Sans réponse" | "Présents" | "Absents";
type MessageFilter = "Tous" | "À répondre" | "Répondus";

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
const isAwaitingReply = (status?: string | null) =>
  status === "Envoyé" || status === "Ouvert" || status === "En attente";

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

  // Chargement direct de l'événement si absent du contexte (ex: juste après achat)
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

  // Liste des invités + réponses aux vœux
  const [guestsList, setGuestsList] = useState<GuestRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<GuestFilter>("Tous");
  const [groupFilter, setGroupFilter] = useState("Tous");
  const [messageFilter, setMessageFilter] = useState<MessageFilter>("Tous");
  const [copiedPersonalLinkId, setCopiedPersonalLinkId] = useState<string | null>(null);

  // Modales (uniquement 2 modales claires : Ajout/Import unifié + Réponse aux vœux)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isWishReplyModalOpen, setIsWishReplyModalOpen] = useState(false);
  const [selectedWishGuest, setSelectedWishGuest] = useState<WishReplyGuest | null>(null);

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

  // Statistiques cohérentes (mutuellement exclusives : À envoyer + Sans réponse + Présents + Absents = Total)
  const stats = useMemo(() => {
    let confirmed = 0;
    let declined = 0;
    let notSent = 0;
    let awaitingReply = 0;
    let totalAccompagnants = 0;

    guestsList.forEach((g) => {
      if (isConfirmed(g.statut_rsvp)) {
        confirmed++;
        totalAccompagnants += Number(g.nombre_accompagnants || 0);
      } else if (isDeclined(g.statut_rsvp)) {
        declined++;
      } else if (isAwaitingReply(g.statut_rsvp)) {
        awaitingReply++;
      } else {
        notSent++;
      }
    });

    return {
      total: guestsList.length,
      confirmed,
      confirmedPersons: confirmed + totalAccompagnants,
      totalAccompagnants,
      declined,
      notSent,
      awaitingReply,
      pendingAll: notSent + awaitingReply,
    };
  }, [guestsList]);

  // Vrais messages/vœux laissés par les invités (sans les tags techniques "[Groupe: ...]")
  const guestsWithMessages = useMemo(() => {
    return guestsList
      .map((g) => {
        const { group, wish } = extractGroupAndWish(g.message);
        return { ...g, group, wish };
      })
      .filter((g) => g.wish.length > 0);
  }, [guestsList]);

  const unrepliedMessagesCount = useMemo(
    () => guestsWithMessages.filter((g) => !g.reply).length,
    [guestsWithMessages]
  );

  const filteredMessages = useMemo(() => {
    if (messageFilter === "À répondre") return guestsWithMessages.filter((g) => !g.reply);
    if (messageFilter === "Répondus") return guestsWithMessages.filter((g) => !!g.reply);
    return guestsWithMessages;
  }, [guestsWithMessages, messageFilter]);

  // Groupes présents
  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    guestsList.forEach((g) => {
      const { group } = extractGroupAndWish(g.message);
      if (group && group !== "Général") set.add(group);
    });
    return Array.from(set);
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
      if (groupFilter !== "Tous") {
        const { group } = extractGroupAndWish(g.message);
        if (group !== groupFilter) return false;
      }
      if (statusFilter === "À envoyer") return isNotSent(g.statut_rsvp);
      if (statusFilter === "Sans réponse") return isAwaitingReply(g.statut_rsvp);
      if (statusFilter === "Présents") return isConfirmed(g.statut_rsvp);
      if (statusFilter === "Absents") return isDeclined(g.statut_rsvp);
      return true;
    });
  }, [guestsList, searchQuery, groupFilter, statusFilter]);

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

  const handleSendWhatsApp = async (guest: GuestRow) => {
    const text = generateAccompanimentMessage({
      modelId: event.invitationModelId,
      eventType: event.type,
      eventName: event.name,
      guestName: guest.nom,
      dateFormatted: formatEventDate(event.date),
      time: event.time && event.time !== "À définir" ? event.time : undefined,
      location: event.location && event.location !== "À définir" ? event.location : undefined,
      link: personalInviteUrl(guest.id),
      tone: "chaleureux",
    });
    const phone = (guest.telephone || "").replace(/\D/g, "");
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    if (isNotSent(guest.statut_rsvp)) await handleUpdateStatus(guest.id, "Envoyé");
  };

  const handleSendSms = async (guest: GuestRow) => {
    const cleanPhone = (guest.telephone || "").replace(/\D/g, "");
    const text = `Bonjour ${guest.nom} ! Nous avons la joie de vous inviter à « ${event?.name || "notre événement"} ».\n\nRetrouvez tous les détails et confirmez votre présence sur votre lien personnel :\n${personalInviteUrl(guest.id)}`;
    const url = cleanPhone ? `sms:${cleanPhone}?&body=${encodeURIComponent(text)}` : `sms:?&body=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    if (isNotSent(guest.statut_rsvp)) await handleUpdateStatus(guest.id, "Envoyé");
  };

  const handleSendEmail = async (guest: GuestRow) => {
    if (!guest.email) return;
    const subject = `Invitation personnelle · ${event?.name || "Votre événement"}`;
    const body = `Bonjour ${guest.nom},\n\nNous avons le plaisir de vous convier à « ${event?.name || "notre événement"} ».\n\nConfirmez votre présence sur votre lien personnel :\n${personalInviteUrl(guest.id)}\n\nAu plaisir de célébrer ce moment avec vous !`;
    window.location.href = `mailto:${guest.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (isNotSent(guest.statut_rsvp)) await handleUpdateStatus(guest.id, "Envoyé");
  };

  const handleCopyPersonalLink = (guestId: string) => {
    navigator.clipboard.writeText(personalInviteUrl(guestId));
    setCopiedPersonalLinkId(guestId);
    setTimeout(() => setCopiedPersonalLinkId(null), 2200);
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

  return (
    <div className="max-w-5xl mx-auto w-full space-y-5 pb-10 animate-in fade-in duration-200">
      {/* En-tête épuré */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Link
            href={`/dashboard/events/${event.id}`}
            className="text-[11px] uppercase tracking-[0.22em] text-[#8f6f33] hover:underline block truncate"
          >
            ← {event.name}
          </Link>
          <h1 className="font-serif text-3xl sm:text-4xl text-gray-900 mt-1">Invités &amp; Réponses</h1>
        </div>

        {/* 2 actions claires uniquement */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-[#f0d999] text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <UserPlus size={14} />
            <span>Ajouter des invités</span>
          </button>
          <button
            type="button"
            onClick={() => exportGuestsToExcel(guestsList, event.name || "Evenium", id)}
            disabled={guestsList.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold border border-gray-200 transition-colors disabled:opacity-40 cursor-pointer"
            title="Exporter la liste de suivi en Excel"
          >
            <FileSpreadsheet size={14} className="text-emerald-700" />
            <span className="hidden sm:inline">Exporter</span>
          </button>
        </div>
      </div>

      {/* Navigation par 3 onglets simples */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-gray-100/90 border border-gray-200/70 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab("guests")}
          className={`flex-1 min-w-fit px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === "guests" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <Users size={15} className={activeTab === "guests" ? "text-[#8f6f33]" : ""} />
          <span>Liste &amp; RSVP</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 tabular-nums">
            {stats.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("messages")}
          className={`flex-1 min-w-fit px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === "messages" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <Heart size={15} className={activeTab === "messages" ? "text-[#8f6f33]" : ""} />
          <span>Messages reçus</span>
          {unrepliedMessagesCount > 0 ? (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E53935] text-white tabular-nums">
              {unrepliedMessagesCount}
            </span>
          ) : guestsWithMessages.length > 0 ? (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 tabular-nums">
              {guestsWithMessages.length}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("thanks")}
          className={`flex-1 min-w-fit px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === "thanks" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <MessageCircleHeart size={15} className={activeTab === "thanks" ? "text-[#8f6f33]" : ""} />
          <span>Remerciements auto</span>
        </button>
      </div>

      {/* ==================== ONGLET 1 : LISTE & RSVP ==================== */}
      {activeTab === "guests" && (
        <section id="rsvps" className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-4 sm:p-6 space-y-5">
          {/* 4 KPI cliquables et cohérents */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-center">
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === "Présents" ? "Tous" : "Présents")}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === "Présents"
                  ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200"
                  : "bg-emerald-50/70 border-emerald-100 hover:border-emerald-300"
              }`}
            >
              <span className="text-[10px] uppercase font-bold text-emerald-700 block">Présents</span>
              <span className="font-sans font-extrabold text-2xl sm:text-3xl tabular-nums text-emerald-800 block mt-0.5">
                {stats.confirmedPersons}
              </span>
              <span className="text-[10px] text-emerald-700/80 font-medium block mt-0.5">
                {stats.totalAccompagnants > 0
                  ? `${stats.confirmed} invité${stats.confirmed > 1 ? "s" : ""} + ${stats.totalAccompagnants} accomp.`
                  : "personne" + (stats.confirmedPersons > 1 ? "s" : "") + " confirmée" + (stats.confirmedPersons > 1 ? "s" : "")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === "Sans réponse" ? "Tous" : "Sans réponse")}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === "Sans réponse"
                  ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200"
                  : "bg-amber-50/70 border-amber-100 hover:border-amber-300"
              }`}
            >
              <span className="text-[10px] uppercase font-bold text-amber-700 block">Sans réponse</span>
              <span className="font-sans font-extrabold text-2xl sm:text-3xl tabular-nums text-amber-800 block mt-0.5">
                {stats.awaitingReply}
              </span>
              <span className="text-[10px] text-amber-700/80 font-medium block mt-0.5">
                {stats.notSent > 0 ? `+ ${stats.notSent} à envoyer` : "Envoyés / ouverts"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === "Absents" ? "Tous" : "Absents")}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === "Absents"
                  ? "bg-rose-50 border-rose-400 ring-2 ring-rose-200"
                  : "bg-rose-50/70 border-rose-100 hover:border-rose-300"
              }`}
            >
              <span className="text-[10px] uppercase font-bold text-rose-700 block">Absents</span>
              <span className="font-sans font-extrabold text-2xl sm:text-3xl tabular-nums text-rose-800 block mt-0.5">
                {stats.declined}
              </span>
              <span className="text-[10px] text-rose-600/80 font-medium block mt-0.5">Déclinés</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("Tous")}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === "Tous"
                  ? "bg-gray-100 border-gray-400 ring-2 ring-gray-200"
                  : "bg-gray-50 border-gray-200/80 hover:border-gray-300"
              }`}
            >
              <span className="text-[10px] uppercase font-bold text-gray-500 block">Total invités</span>
              <span className="font-sans font-extrabold text-2xl sm:text-3xl tabular-nums text-gray-900 block mt-0.5">
                {stats.total}
              </span>
              <span className="text-[10px] text-gray-400 font-medium block mt-0.5">Dans votre liste</span>
            </button>
          </div>

          {/* Recherche + 5 filtres mutuellement exclusifs */}
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher nom, téléphone, email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50/60 text-xs text-gray-800 placeholder-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                {(
                  [
                    { key: "Tous", count: stats.total },
                    { key: "À envoyer", count: stats.notSent },
                    { key: "Sans réponse", count: stats.awaitingReply },
                    { key: "Présents", count: stats.confirmed },
                    { key: "Absents", count: stats.declined },
                  ] as { key: GuestFilter; count: number }[]
                ).map(({ key, count }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      statusFilter === key ? "bg-[#281a10] text-[#f7e7b4]" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {key} ({count})
                  </button>
                ))}
              </div>
            </div>

            {availableGroups.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs">
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mr-1 flex items-center gap-1 shrink-0">
                  <Layers size={12} /> Groupe :
                </span>
                <button
                  type="button"
                  onClick={() => setGroupFilter("Tous")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    groupFilter === "Tous" ? "bg-[#b8924a] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  Tous
                </button>
                {availableGroups.map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setGroupFilter(grp)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      groupFilter === grp ? "bg-[#b8924a] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {grp} ({guestsList.filter((g) => extractGroupAndWish(g.message).group === grp).length})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tableau des invités */}
          <div className="border border-gray-100 rounded-2xl overflow-hidden">
            {filteredGuests.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fbf7f0] text-gray-600 uppercase text-[10px] tracking-wider border-b border-[#b8924a]/20">
                    <tr>
                      <th className="px-4 py-3 font-bold">Invité</th>
                      <th className="px-4 py-3 font-bold">Contact</th>
                      <th className="px-4 py-3 font-bold">Groupe</th>
                      <th className="px-4 py-3 font-bold text-center">Statut</th>
                      <th className="px-4 py-3 font-bold text-center">Places</th>
                      <th className="px-4 py-3 font-bold text-right">Envoyer / Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredGuests.map((g) => {
                      const { group, wish } = extractGroupAndWish(g.message);
                      const totalPlaces = 1 + (Number(g.nombre_accompagnants) || 0);
                      const isCopied = copiedPersonalLinkId === g.id;

                      return (
                        <tr key={g.id} className="hover:bg-amber-50/20 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center font-bold text-xs shrink-0">
                                {g.nom.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <span className="font-semibold text-gray-900 block truncate">{g.nom}</span>
                                <div className="flex items-center gap-2 mt-0.5">
                                  {g.created_at && (
                                    <span className="text-[10px] text-gray-400 font-mono">
                                      {new Date(g.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                                    </span>
                                  )}
                                  {wish && (
                                    <button
                                      type="button"
                                      onClick={() => openWishReplyModal({ ...g, wish })}
                                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full cursor-pointer ${
                                        g.reply
                                          ? "bg-emerald-50 text-emerald-700"
                                          : "bg-amber-50 text-[#8f6f33] hover:bg-amber-100"
                                      }`}
                                      title={`Voir le message : « ${wish} »`}
                                    >
                                      💌 {g.reply ? "Répondu" : "Mot reçu"}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3">
                            {g.telephone && <p className="text-gray-700 font-mono text-[11px] font-medium">{g.telephone}</p>}
                            {g.email && <p className="text-gray-400 text-[10px] truncate max-w-[160px]">{g.email}</p>}
                            {!g.telephone && !g.email && <span className="text-gray-300 italic text-[11px]">Non renseigné</span>}
                          </td>

                          <td className="px-4 py-3">
                            <span className="inline-block px-2 py-0.5 rounded-full bg-[#b8924a]/10 text-[#8f6f33] text-[10px] font-bold">
                              {group || "Général"}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-center">
                            <select
                              value={g.statut_rsvp === "Décliné" ? "Refusé" : g.statut_rsvp || "Non envoyé"}
                              onChange={(e) => handleUpdateStatus(g.id, e.target.value)}
                              className={`text-xs font-bold px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none ${
                                isConfirmed(g.statut_rsvp)
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : isDeclined(g.statut_rsvp)
                                  ? "bg-rose-50 text-rose-800 border-rose-200"
                                  : g.statut_rsvp === "Ouvert"
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : g.statut_rsvp === "Envoyé"
                                  ? "bg-blue-50 text-blue-800 border-blue-200"
                                  : "bg-gray-100 text-gray-700 border-gray-200"
                              }`}
                            >
                              <option value="Non envoyé">⚪ À envoyer</option>
                              <option value="Envoyé">✉️ Envoyé</option>
                              <option value="Ouvert">👀 Ouvert</option>
                              <option value="Confirmé">✓ Présent</option>
                              <option value="Refusé">✕ Absent</option>
                            </select>
                          </td>

                          <td className="px-4 py-3 text-center text-gray-700 font-semibold whitespace-nowrap">
                            {totalPlaces > 1 ? `${totalPlaces} (+${g.nombre_accompagnants})` : "1"}
                          </td>

                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {g.telephone && (
                                <button
                                  type="button"
                                  onClick={() => handleSendWhatsApp(g)}
                                  className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                                  title="Envoyer / relancer sur WhatsApp avec son lien personnel"
                                >
                                  <MessageCircle size={15} />
                                </button>
                              )}
                              {g.telephone && (
                                <button
                                  type="button"
                                  onClick={() => handleSendSms(g)}
                                  className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                  title="Envoyer par SMS avec son lien personnel"
                                >
                                  <Smartphone size={15} />
                                </button>
                              )}
                              {g.email && (
                                <button
                                  type="button"
                                  onClick={() => handleSendEmail(g)}
                                  className="p-1.5 rounded-lg text-[#b8924a] hover:bg-amber-50 transition-colors cursor-pointer"
                                  title="Envoyer par email avec son lien personnel"
                                >
                                  <Mail size={15} />
                                </button>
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
            ) : (
              <div className="p-10 text-center bg-gray-50/50 space-y-2">
                <Users size={28} className="mx-auto text-gray-300" />
                <p className="text-xs font-semibold text-gray-700">Aucun invité à afficher</p>
                <p className="text-[11px] text-gray-400">
                  {searchQuery || groupFilter !== "Tous" || statusFilter !== "Tous"
                    ? "Essayez de modifier votre recherche ou vos filtres."
                    : "Ajoutez vos premiers invités depuis votre répertoire, Excel ou manuellement."}
                </p>
                {!searchQuery && groupFilter === "Tous" && statusFilter === "Tous" && (
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(true)}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black text-[#f0d999] text-xs font-bold cursor-pointer"
                  >
                    <UserPlus size={13} /> Ajouter des invités
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================== ONGLET 2 : MESSAGES REÇUS ==================== */}
      {activeTab === "messages" && (
        <section
          id="livredor"
          className="bg-gradient-to-br from-[#1c1209] via-[#24170d] to-[#140b06] text-[#f7eedc] rounded-3xl border border-[#c9a45e]/40 shadow-xl p-5 sm:p-7 relative overflow-hidden space-y-5"
        >
          <div className="absolute top-0 right-0 w-72 h-72 bg-gradient-to-br from-[#c9a45e]/15 to-transparent rounded-full blur-2xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4 relative z-10">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl text-white">
                Messages des invités {guestsWithMessages.length > 0 ? `(${guestsWithMessages.length})` : ""}
              </h2>
              <p className="text-xs text-[#d9c08c]/80 mt-0.5">
                Les vœux et petits mots laissés par vos convives lors de leur réponse.
              </p>
            </div>

            {guestsWithMessages.length > 0 && (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { key: "Tous", count: guestsWithMessages.length },
                    { key: "À répondre", count: unrepliedMessagesCount },
                    { key: "Répondus", count: guestsWithMessages.length - unrepliedMessagesCount },
                  ] as { key: MessageFilter; count: number }[]
                ).map(({ key, count }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMessageFilter(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      messageFilter === key
                        ? "bg-[#c9a45e] text-[#1a0f07]"
                        : "bg-white/10 text-white/80 hover:bg-white/15"
                    }`}
                  >
                    {key} ({count})
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredMessages.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
              {filteredMessages.map((g) => (
                <div
                  key={g.id}
                  className="bg-black/40 border border-[#c9a45e]/30 hover:border-[#c9a45e]/60 rounded-2xl p-4 flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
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

                    {g.reply && (
                      <div className="mt-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs space-y-0.5">
                        <span className="text-[10px] uppercase font-bold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 size={11} /> Votre réponse :
                        </span>
                        <p className="text-gray-300 italic text-[11px] leading-relaxed">« {g.reply} »</p>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                    {g.reply ? (
                      <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle2 size={11} /> Répondu
                      </span>
                    ) : (
                      <span className="text-[10px] text-amber-400/90 font-medium">À répondre</span>
                    )}
                    <button
                      type="button"
                      onClick={() => openWishReplyModal(g)}
                      className="px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#20ba5a] text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ml-auto"
                    >
                      <MessageCircle size={13} />
                      <span>{g.reply ? "Modifier" : "Répondre"}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-black/30 border border-[#c9a45e]/20 rounded-2xl p-8 text-center max-w-lg mx-auto relative z-10">
              <span className="text-2xl mb-2 block">💌</span>
              <p className="text-sm font-semibold text-[#f5dfaa] mb-1">
                {guestsWithMessages.length === 0
                  ? "Aucun message reçu pour le moment"
                  : "Aucun message dans ce filtre"}
              </p>
              <p className="text-xs text-gray-300 leading-relaxed">
                {guestsWithMessages.length === 0
                  ? "Dès qu'un invité confirme sa présence et vous laisse un mot doux, il apparaîtra ici et vous pourrez lui répondre en 1 clic."
                  : "Changez le filtre ci-dessus pour voir vos autres messages."}
              </p>
            </div>
          )}
        </section>
      )}

      {/* ==================== ONGLET 3 : REMERCIEMENTS AUTO ==================== */}
      {activeTab === "thanks" && <RsvpThanksCard eventId={id} />}

      {/* Modale unifiée d'ajout / import d'invités */}
      <AddGuestsModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        eventId={id}
        existingGuests={guestsList}
        onAdded={fetchGuestsData}
      />

      {/* Modale de réponse aux vœux */}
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
