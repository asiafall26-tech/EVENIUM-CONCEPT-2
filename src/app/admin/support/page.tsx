"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  LifeBuoy,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Eye,
  Paperclip,
  Download,
  Volume2,
  FileText,
  Image as ImageIcon,
  Search,
  MessageSquare,
  Wrench,
  Hourglass,
  CheckCheck,
  AlertTriangle,
  Loader2,
  Mic,
  Send,
  X,
} from "lucide-react";
import {
  getSupportTickets,
  updateTicketStatus,
  type SupportAttachment,
  type SupportTicketStatus,
} from "@/app/actions/support";
import { Modal } from "@/components/ui/Modal";
import { useBadgeStore } from "@/store/BadgeStore";
import { AudioMessagePlayer } from "@/components/messaging/AudioMessagePlayer";
import { createClient } from "@/utils/supabase/client";
import { normalizeSupportStatus } from "@/lib/support/supportPayload";

type FilterStatus = "tous" | SupportTicketStatus | "rejete";

const STATUS_META: Record<
  SupportTicketStatus,
  { label: string; short: string; pill: string; icon: typeof Hourglass }
> = {
  "en attente": {
    label: "En attente",
    short: "En attente",
    pill: "bg-[#faf5e8] text-[#8f6f33] border-[#e2cfa4]",
    icon: Hourglass,
  },
  "en cours de résolution": {
    label: "En cours de résolution",
    short: "En cours",
    pill: "bg-amber-50 text-amber-800 border-amber-200",
    icon: Wrench,
  },
  résolu: {
    label: "Résolu",
    short: "Résolu",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
  },
};

function formatDateTime(iso: string) {
  try {
    const d = new Date(iso);
    return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" })} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
  } catch {
    return iso;
  }
}

function getInitials(name?: string | null) {
  return (name || "U")
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("tous");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [adminNote, setAdminNote] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refreshBadges = useBadgeStore((s) => s.refresh);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const fetchTickets = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    const { data, error } = await getSupportTickets();
    if (!error) {
      setTickets(data);
      setSelectedTicket((prev: any) => {
        if (!prev) return null;
        const fresh = data.find((t: any) => t.id === prev.id);
        return fresh ? { ...fresh, profile: Array.isArray(fresh.profiles) ? fresh.profiles[0] : fresh.profiles } : prev;
      });
    } else if (error.includes("n'existe pas encore")) {
      setTickets([]);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  // Chargement initial + écoute temps réel Supabase sur `support_tickets`
  useEffect(() => {
    fetchTickets();
    const supabase = createClient();
    const channel = supabase
      .channel("admin-support-page-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, () => {
        fetchTickets(false);
        refreshBadges(true);
      })
      .subscribe();

    const onLocalUpdate = () => fetchTickets(false);
    window.addEventListener("evenium_support_updated", onLocalUpdate);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener("evenium_support_updated", onLocalUpdate);
    };
  }, [fetchTickets, refreshBadges]);

  const handleUpdateStatus = async (
    ticketId: string,
    nextStatus: SupportTicketStatus,
    note?: string
  ) => {
    setUpdatingId(ticketId);
    const result = await updateTicketStatus(ticketId, nextStatus, note);
    setUpdatingId(null);

    if (result.success) {
      await fetchTickets(false);
      refreshBadges(true);
      if (nextStatus === "en cours de résolution") {
        showToast("Statut passé « En cours de résolution » — le client a été notifié.");
      } else if (nextStatus === "résolu") {
        showToast("Statut passé « Résolu » — le client a été notifié pour confirmation.");
      } else {
        showToast("Statut remis « En attente ».");
      }
      if (note !== undefined) setAdminNote("");
    } else {
      alert("Erreur : " + result.error);
    }
  };

  const counts = useMemo(() => {
    let attente = 0;
    let enCours = 0;
    let resolu = 0;
    let rejete = 0;
    for (const t of tickets) {
      const st = normalizeSupportStatus(t.status);
      if (st === "en attente") attente++;
      else if (st === "en cours de résolution") enCours++;
      else if (st === "résolu") resolu++;
      if (t.clientConfirmation === "rejected") rejete++;
    }
    return { total: tickets.length, attente, enCours, resolu, rejete };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const st = normalizeSupportStatus(t.status);
      if (filterStatus === "rejete" && t.clientConfirmation !== "rejected") return false;
      if (filterStatus !== "tous" && filterStatus !== "rejete" && st !== filterStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const profile = Array.isArray(t.profiles) ? t.profiles[0] : t.profiles;
        const hay = [t.subject, t.cleanMessage, profile?.full_name, profile?.email, t.adminNote]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [tickets, filterStatus, searchQuery]);

  const openTicket = (t: any) => {
    const profile = Array.isArray(t.profiles) ? t.profiles[0] : t.profiles;
    setSelectedTicket({ ...t, profile });
    setAdminNote(t.adminNote || "");
  };

  const renderStatusPill = (status: string) => {
    const st = normalizeSupportStatus(status);
    const meta = STATUS_META[st];
    const Icon = meta.icon;
    return (
      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${meta.pill}`}>
        <Icon size={13} />
        <span>{meta.label}</span>
      </span>
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-in fade-in duration-300">
      {/* EN-TÊTE ÉDITORIAL LUXE */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              En direct
            </span>
            <span className="text-[11px] uppercase tracking-[0.2em] text-[#8f6f33] font-semibold">
              Conciergerie Support
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#1d120a] flex items-center gap-2.5">
            <span>Support &amp; Réclamations</span>
            <LifeBuoy size={26} className="text-[#b8924a] shrink-0" />
          </h1>
          <p className="text-sm text-[#6b5434] mt-1">
            Suivez les réclamations en temps réel, faites évoluer les statuts et recevez les confirmations clients.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchTickets(true);
            refreshBadges(true);
          }}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-white border border-[#e4d8c4] text-xs font-bold text-[#1d120a] hover:border-[#b8924a] shadow-2xs transition-all cursor-pointer self-start sm:self-auto disabled:opacity-60"
        >
          <RefreshCw size={14} className={`text-[#b8924a] ${refreshing ? "animate-spin" : ""}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* TOAST DE CONFIRMATION */}
      {toast && (
        <div className="p-3.5 rounded-2xl bg-[#1c140e] text-[#f5dfaa] border border-[#b8924a]/40 text-xs font-semibold flex items-center gap-2.5 shadow-lg animate-in slide-in-from-top-2 duration-200">
          <CheckCircle2 size={16} className="text-[#d4af37] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* 4 CARTES KPI CLIQUABLES */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            id: "tous" as FilterStatus,
            label: "Total demandes",
            value: counts.total,
            tone: "text-[#1d120a]",
            dot: "bg-[#1d120a]",
          },
          {
            id: "en attente" as FilterStatus,
            label: "En attente",
            value: counts.attente,
            tone: "text-[#8f6f33]",
            dot: "bg-[#b8924a]",
          },
          {
            id: "en cours de résolution" as FilterStatus,
            label: "En cours",
            value: counts.enCours,
            tone: "text-amber-700",
            dot: "bg-amber-500",
          },
          {
            id: "résolu" as FilterStatus,
            label: "Résolus",
            value: counts.resolu,
            tone: "text-emerald-700",
            dot: "bg-emerald-500",
          },
        ].map((kpi) => {
          const active = filterStatus === kpi.id;
          return (
            <button
              key={kpi.id}
              type="button"
              onClick={() => setFilterStatus(kpi.id)}
              className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                active
                  ? "bg-[#1c140e] text-[#fbf6ee] border-[#1c140e] shadow-md"
                  : "bg-white border-[#ece2d0] hover:border-[#b8924a]/60 shadow-2xs"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    active ? "text-[#f0d999]" : "text-[#6b5434]"
                  }`}
                >
                  {kpi.label}
                </span>
                <span className={`w-2 h-2 rounded-full ${active ? "bg-[#f0d999]" : kpi.dot}`} />
              </div>
              <p
                className={`font-serif text-3xl font-bold mt-2 tabular-nums ${
                  active ? "text-white" : kpi.tone
                }`}
              >
                {kpi.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* BARRE DE RECHERCHE & FILTRES */}
      <div className="bg-white rounded-2xl border border-[#ece2d0] p-3.5 sm:p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8f6f33]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par client, sujet ou message…"
            className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-[#faf7f2] border border-[#e4d8c4] text-xs sm:text-sm text-[#1d120a] placeholder-[#8a7a66] outline-none focus:border-[#b8924a] focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
              aria-label="Effacer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: "tous", label: `Tous (${counts.total})` },
              { id: "en attente", label: `En attente (${counts.attente})` },
              { id: "en cours de résolution", label: `En cours (${counts.enCours})` },
              { id: "résolu", label: `Résolus (${counts.resolu})` },
              ...(counts.rejete > 0
                ? [{ id: "rejete" as FilterStatus, label: `⚠️ À revoir (${counts.rejete})` }]
                : []),
            ] as const
          ).map((tab) => {
            const active = filterStatus === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-[#1c140e] text-[#f0d999]"
                    : "bg-[#faf7f2] text-[#4a3d30] hover:bg-[#f2e8d5] border border-[#e8dcc7]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* LISTE DES RÉCLAMATIONS (CARTES RESPONSIVES ÉLÉGANTES) */}
      {loading ? (
        <div className="bg-white rounded-3xl border border-[#ece2d0] p-12 text-center text-sm text-[#6b5434] flex items-center justify-center gap-2.5">
          <Loader2 size={18} className="animate-spin text-[#b8924a]" />
          <span>Chargement des réclamations…</span>
        </div>
      ) : filteredTickets.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#ece2d0] p-12 text-center space-y-2">
          <AlertCircle size={32} className="mx-auto text-[#d4c4a8]" />
          <p className="font-serif text-lg text-[#1d120a]">Aucune réclamation dans ce filtre</p>
          <p className="text-xs text-[#6b5434]">
            Les nouvelles demandes apparaîtront automatiquement ici en temps réel.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredTickets.map((t) => {
            const profile = Array.isArray(t.profiles) ? t.profiles[0] : t.profiles;
            const status = normalizeSupportStatus(t.status);
            const isBusy = updatingId === t.id;
            const roleLabel = profile?.role === "prestataire" ? "Prestataire" : "Organisateur";
            const previewText = t.cleanMessage?.trim()
              ? t.cleanMessage
              : t.audioUrl
                ? "Message vocal envoyé par l'utilisateur"
                : t.attachments?.length
                  ? `${t.attachments.length} pièce(s) jointe(s)`
                  : "Aucun texte supplémentaire";

            return (
              <article
                key={t.id}
                className={`bg-white rounded-3xl border shadow-2xs hover:shadow-md transition-all p-5 sm:p-6 space-y-4 ${
                  t.clientConfirmation === "rejected"
                    ? "border-rose-300 ring-1 ring-rose-100"
                    : status === "en attente"
                      ? "border-[#e2cfa4]"
                      : status === "en cours de résolution"
                        ? "border-amber-200"
                        : "border-[#ece2d0]"
                }`}
              >
                {/* Ligne haute : auteur + date + statut */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#1c140e] text-[#f0d999] font-serif font-bold text-sm flex items-center justify-center shrink-0">
                      {getInitials(profile?.full_name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-sm sm:text-base text-[#1d120a] truncate">
                          {profile?.full_name || "Utilisateur"}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#faf7f2] border border-[#e4d8c4] text-[#7a5e2b]">
                          {roleLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#8a7a66] mt-0.5 flex items-center gap-1.5">
                        <Clock size={11} />
                        <span>{formatDateTime(t.created_at)}</span>
                        {profile?.email && <span className="hidden sm:inline">· {profile.email}</span>}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
                    {renderStatusPill(status)}
                  </div>
                </div>

                {/* Corps : sujet + texte propre (SANS JSON brut) + badges média */}
                <div className="bg-[#faf7f2] rounded-2xl border border-[#eee4d3] p-4 space-y-2">
                  <h4 className="font-serif text-base sm:text-lg font-bold text-[#1d120a]">
                    {t.subject}
                  </h4>
                  <p className="text-xs sm:text-sm text-[#4a3d30] leading-relaxed line-clamp-3 whitespace-pre-line">
                    {previewText}
                  </p>

                  {(t.audioUrl || (t.attachments && t.attachments.length > 0)) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                      {t.audioUrl && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#e4d8c4] text-[11px] font-bold text-[#8f6f33]">
                          <Mic size={12} />
                          <span>Note vocale{t.audioDuration ? ` · ${t.audioDuration}s` : ""}</span>
                        </span>
                      )}
                      {t.attachments && t.attachments.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#e4d8c4] text-[11px] font-bold text-blue-700">
                          <Paperclip size={12} />
                          <span>
                            {t.attachments.length} pièce{t.attachments.length > 1 ? "s" : ""} jointe
                            {t.attachments.length > 1 ? "s" : ""}
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Statut de confirmation client */}
                {t.clientConfirmation === "confirmed" && (
                  <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                    <CheckCheck size={15} className="text-emerald-600 shrink-0" />
                    <span>
                      Le client a confirmé que le problème est résolu
                      {t.clientConfirmedAt ? ` (${formatDateTime(t.clientConfirmedAt)})` : ""}.
                    </span>
                  </div>
                )}

                {t.clientConfirmation === "rejected" && (
                  <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                    <AlertTriangle size={15} className="text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Le client signale que le problème n&apos;est pas encore résolu</p>
                      {t.clientConfirmationNote && (
                        <p className="mt-0.5 text-rose-700 italic">« {t.clientConfirmationNote} »</p>
                      )}
                    </div>
                  </div>
                )}

                {status === "résolu" && !t.clientConfirmation && (
                  <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#faf7f2] border border-[#e6d7bd] text-[#7a5e2b] text-xs font-medium">
                    <Clock size={13} className="shrink-0" />
                    <span>En attente de confirmation du client.</span>
                  </div>
                )}

                {/* Barre d'actions rapides : changement de statut en 1 clic + Voir + Messagerie */}
                <div className="pt-3 border-t border-[#f1e8da] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#8a7a66] mr-1">
                      Statut :
                    </span>
                    {(["en attente", "en cours de résolution", "résolu"] as SupportTicketStatus[]).map((st) => {
                      const active = status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={active || isBusy}
                          onClick={() => handleUpdateStatus(t.id, st)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:cursor-default ${
                            active
                              ? "bg-[#1c140e] text-[#f0d999] border-[#1c140e]"
                              : "bg-white text-[#4a3d30] border-[#e2d6c3] hover:border-[#b8924a] hover:bg-[#faf7f2] disabled:opacity-50"
                          }`}
                        >
                          {isBusy && !active ? "…" : STATUS_META[st].short}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <Link
                      href={`/admin/messages?userId=${encodeURIComponent(t.user_id)}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#e4d8c4] hover:border-[#b8924a] text-xs font-bold text-[#1d120a] transition-colors"
                    >
                      <MessageSquare size={13} className="text-[#b8924a]" />
                      <span>Messagerie</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => openTicket(t)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1c140e] hover:bg-[#2d2117] text-[#f0d999] text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Eye size={13} />
                      <span>Détails</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODALE DÉTAILS & TRAITEMENT */}
      <Modal
        isOpen={selectedTicket !== null}
        onClose={() => setSelectedTicket(null)}
        title="Détails de la réclamation"
        maxWidth="2xl"
      >
        {selectedTicket && (
          <div className="space-y-5">
            {/* Auteur + Statut */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-gray-100">
              <div>
                <h3 className="font-serif text-xl font-bold text-[#1d120a]">{selectedTicket.subject}</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Par{" "}
                  <span className="font-bold text-gray-900">
                    {selectedTicket.profile?.full_name || "Utilisateur"}
                  </span>{" "}
                  ({selectedTicket.profile?.role === "prestataire" ? "Prestataire" : "Organisateur"}) ·{" "}
                  {formatDateTime(selectedTicket.created_at)}
                </p>
              </div>
              <div>{renderStatusPill(selectedTicket.status)}</div>
            </div>

            {/* Message propre */}
            {selectedTicket.cleanMessage && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Message de l&apos;utilisateur
                </span>
                <div className="bg-[#faf7f2] p-4 rounded-2xl border border-[#e8dcc7] text-gray-800 whitespace-pre-wrap text-sm leading-relaxed max-h-60 overflow-y-auto">
                  {selectedTicket.cleanMessage}
                </div>
              </div>
            )}

            {/* Note vocale */}
            {selectedTicket.audioUrl && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-[#8f6f33] flex items-center gap-1.5 uppercase tracking-wider">
                  <Volume2 size={14} /> Note vocale jointe
                </span>
                <div className="p-3.5 bg-[#faf6ee] rounded-2xl border border-[#b8924a]/30">
                  <AudioMessagePlayer
                    src={selectedTicket.audioUrl}
                    duration={selectedTicket.audioDuration}
                    isMe={false}
                  />
                </div>
              </div>
            )}

            {/* Pièces jointes */}
            {selectedTicket.attachments && selectedTicket.attachments.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-gray-500 flex items-center gap-1.5 uppercase tracking-wider">
                  <Paperclip size={14} /> Pièces jointes ({selectedTicket.attachments.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedTicket.attachments.map((att: SupportAttachment, i: number) => (
                    <a
                      key={i}
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200 hover:border-[#b8924a] hover:bg-[#faf6ee]/50 transition-all text-xs group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {att.type === "image" ? (
                          <ImageIcon size={16} className="text-[#b8924a] shrink-0" />
                        ) : (
                          <FileText size={16} className="text-blue-600 shrink-0" />
                        )}
                        <span className="font-semibold text-gray-900 truncate group-hover:text-[#8f6f33]">
                          {att.name}
                        </span>
                      </div>
                      <Download size={14} className="text-gray-400 group-hover:text-[#8f6f33] shrink-0 ml-2" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Retour de confirmation du client */}
            {selectedTicket.clientConfirmation === "confirmed" && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCheck size={16} className="text-emerald-600 shrink-0" />
                <span>Le client a confirmé que le problème est résolu.</span>
              </div>
            )}
            {selectedTicket.clientConfirmation === "rejected" && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle size={15} className="text-rose-600" />
                  Le client indique que le problème persiste
                </p>
                {selectedTicket.clientConfirmationNote && (
                  <p className="italic text-rose-700">« {selectedTicket.clientConfirmationNote} »</p>
                )}
              </div>
            )}

            {/* Note de suivi & Changement de statut avec notification client */}
            <div className="border-t border-gray-100 pt-4 space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-600">
                Note de suivi transmise au client (facultatif)
              </label>
              <textarea
                rows={3}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Ex : Nous avons vérifié votre paiement et activé votre invitation. Merci de vérifier…"
                className="w-full p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-900 outline-none focus:border-[#b8924a] focus:bg-white resize-none"
              />

              <p className="text-xs font-bold text-gray-700">
                Modifier le statut (notifie automatiquement le client pour « En cours » et « Résolu ») :
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(["en attente", "en cours de résolution", "résolu"] as SupportTicketStatus[]).map((st) => {
                  const isCurrent = normalizeSupportStatus(selectedTicket.status) === st;
                  const meta = STATUS_META[st];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={updatingId === selectedTicket.id}
                      onClick={() => handleUpdateStatus(selectedTicket.id, st, adminNote)}
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                        st === "résolu"
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                          : st === "en cours de résolution"
                            ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-500"
                            : isCurrent
                              ? "bg-[#1c140e] text-[#f0d999] border-[#1c140e]"
                              : "bg-[#faf7f2] hover:bg-[#f2e8d5] text-[#7a5e2b] border-[#e2cfa4]"
                      }`}
                    >
                      {updatingId === selectedTicket.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Icon size={14} />
                      )}
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-gray-100">
              <Link
                href={`/admin/messages?userId=${encodeURIComponent(selectedTicket.user_id)}`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#faf7f2] border border-[#e4d8c4] text-xs font-bold text-[#7a5e2b] hover:bg-[#f2e8d5]"
              >
                <Send size={13} />
                <span>Ouvrir la messagerie avec ce client</span>
              </Link>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="px-5 py-2.5 bg-[#1c140e] text-white rounded-xl text-xs font-bold hover:bg-black cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
