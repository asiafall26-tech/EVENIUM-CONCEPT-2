"use client";

import { notFound } from "next/navigation";
import Link from "next/link";
import { Calendar, MapPin, Eye, ChevronRight, Heart, Wallet, CalendarDays, Sparkles, Check, Copy, MessageCircle, Clock, Plus, RefreshCw } from "lucide-react";
import { use, useState, useEffect } from "react";
import { useEvents } from "@/store/EventsContext";
import { createClient } from "@/utils/supabase/client";
import WhatsAppShareWidget from "@/components/invitations/WhatsAppShareWidget";
import { ContactSupportButton } from "@/components/ContactSupportButton";
import PendingPaymentBanner from "@/components/payments/PendingPaymentBanner";
import { extractGroupAndWish } from "@/lib/guestImportUtils";
import { getWishRepliesAction } from "@/app/actions/wishReplies";
import { getEventBudgetAndExpensesAction } from "@/app/actions/budgetActions";
import { getEventAgendaAction } from "@/app/actions/agendaActions";
import { getPersonalEventTrackingAction } from "@/app/actions/personalTrackingActions";
import {
  detectPersonalKind,
  extractPersonalTracking,
  personalKindLabel,
  type PersonalTrackingState,
} from "@/lib/personalCardMode";

/** « 2026-11-14 » → « samedi 14 novembre 2026 » */
const longDate = (d?: string) => {
  if (!d || d === "À définir") return "";
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00` : d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};
const shortTime = (t?: string) => (t && t !== "À définir" ? t.slice(0, 5).replace(":", "h") : "");

/** Tableau de bord d'un événement : détails, partage de l'invitation, réponses. */
export default function EventDashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { events, isLoaded, refreshEvents } = useEvents();
  const supabase = createClient();

  const eventFromContext = events.find((e) => e.id === id);
  const [directEvent, setDirectEvent] = useState<any>(null);
  const [loadingDirect, setLoadingDirect] = useState(!eventFromContext);
  const [notFoundTriggered, setNotFoundTriggered] = useState(false);
  const [stats, setStats] = useState({
    total: 0,
    confirmed: 0,
    confirmedPersons: 0,
    declined: 0,
    pending: 0,
    messages: 0,
    unreplied: 0,
  });
  const [toolsSummary, setToolsSummary] = useState<{
    budgetTotal: number;
    budgetSpent: number;
    agendaCount: number;
    agendaDone: number;
    nextAgendaTitle: string;
  }>({ budgetTotal: 0, budgetSpent: 0, agendaCount: 0, agendaDone: 0, nextAgendaTitle: "" });
  const [personalTracking, setPersonalTracking] = useState<PersonalTrackingState | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [refreshingPersonal, setRefreshingPersonal] = useState(false);

  const event = eventFromContext || directEvent;
  const personalKind = event ? detectPersonalKind(event) : null;

  // Événement absent du contexte (ex. juste après l'achat) : lecture directe
  useEffect(() => {
    if (eventFromContext) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingDirect(false);
      return;
    }
    const toEvent = (data: any) => ({
      id: data.id,
      name: data.name,
      type: data.type,
      date: data.date || "À définir",
      time: data.time || "À définir",
      location: data.location || "À définir",
      plan: data.plan,
      format: data.format,
      status: data.status,
      invitationModelId: data.invitation_model_id,
      invitationContent: data.invitation_content ?? null,
    });
    (async () => {
      try {
        let { data } = await supabase.from("events").select("*").eq("id", id).maybeSingle();
        if (!data) {
          const { data: auth } = await supabase.auth.getUser();
          if (auth?.user) ({ data } = await supabase.from("events").select("*").eq("id", id).maybeSingle());
        }
        if (data) {
          setDirectEvent(toEvent(data));
          refreshEvents();
        } else if (isLoaded) setNotFoundTriggered(true);
      } catch {
        if (isLoaded) setNotFoundTriggered(true);
      } finally {
        setLoadingDirect(false);
      }
    })();
  }, [id, eventFromContext, isLoaded, supabase, refreshEvents]);

  // Mode léger (Vœu / Mot doux / Couple) : suivi Ouvert + Réaction + Petit mot uniquement
  useEffect(() => {
    if (!event || !personalKind) return;
    setPersonalTracking(extractPersonalTracking((event as any).invitationContent || (event as any).invitation_content));
    getPersonalEventTrackingAction(id)
      .then((trk) => {
        if (trk) setPersonalTracking(trk);
      })
      .catch(() => {});
  }, [id, event?.id, personalKind]);

  // Réponses, Budget Planner & Agenda (uniquement pour les grands événements)
  useEffect(() => {
    if (!event || personalKind) return;
    Promise.all([
      supabase
        .from("guests")
        .select("id, statut_rsvp, nombre_accompagnants, message")
        .eq("event_id", id),
      getWishRepliesAction(id),
      getEventBudgetAndExpensesAction(id),
      getEventAgendaAction(id),
    ]).then(([{ data }, repliesMap, budgetRes, agendaRes]) => {
      if (data) {
        const confirmedRows = data.filter((g: any) => g.statut_rsvp === "Confirmé");
        const confirmed = confirmedRows.length;
        const confirmedPersons = confirmedRows.reduce(
          (sum: number, g: any) => sum + 1 + Number(g.nombre_accompagnants || 0),
          0
        );
        const declined = data.filter((g: any) => g.statut_rsvp === "Refusé" || g.statut_rsvp === "Décliné").length;
        const withWish = data.filter((g: any) => extractGroupAndWish(g.message).wish.length > 0);
        const unreplied = withWish.filter((g: any) => !repliesMap[g.id]?.reply).length;
        setStats({
          total: data.length,
          confirmed,
          confirmedPersons,
          declined,
          pending: data.length - confirmed - declined,
          messages: withWish.length,
          unreplied,
        });
      }

      const budgetTotal = budgetRes?.event?.budgetTotal || 0;
      const budgetSpent = (budgetRes?.expenses || [])
        .filter((e) => e.status === "Payé")
        .reduce((sum, e) => sum + Number(e.amount || 0), 0);

      const agendaItems = agendaRes?.items || [];
      const upcoming = [...agendaItems]
        .filter((i) => !i.done)
        .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));

      setToolsSummary({
        budgetTotal,
        budgetSpent,
        agendaCount: agendaItems.length,
        agendaDone: agendaItems.filter((i) => i.done).length,
        nextAgendaTitle: upcoming[0]?.title || "",
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, event?.id]);

  if (loadingDirect && !event) {
    return (
      <div className="flex h-[60vh] w-full items-center justify-center">
        <div className="w-10 h-10 border-2 border-[#b8924a] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (notFoundTriggered || (!event && !loadingDirect && isLoaded)) notFound();
  if (!event) return null;

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/invite/${event.id}` : `/invite/${event.id}`;
  const when = [longDate(event.date), shortTime(event.time)].filter(Boolean).join(" · ");
  const where = event.location && event.location !== "À définir" ? event.location : "";

  /* ───────────────────────────────────────────────────────────────────────────
   * MODE LÉGER AUTOMATIQUE POUR VŒUX, MOTS DOUX & INVITATIONS COUPLE (1-À-1)
   * Aucun onglet Invités, Budget, Agenda ou Présents/Absents : juste l'essentiel.
   * ─────────────────────────────────────────────────────────────────────────── */
  if (personalKind) {
    const label = personalKindLabel(personalKind);
    const isPendingPayment = event.status === "pending_payment";
    const waIntro =
      personalKind === "mot_doux"
        ? `J'ai écrit un petit mot doux pour toi ✨\nOuvre-le ici : ${shareUrl}`
        : personalKind === "couple"
          ? `J'ai une invitation secrète pour nous deux ❤️\nDécouvre-la ici : ${shareUrl}`
          : `J'ai une petite surprise pour toi ✨\nDécouvre mon vœu ici : ${shareUrl}`;

    const handleCopyPersonal = () => {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    };

    const handleRefreshPersonal = async () => {
      setRefreshingPersonal(true);
      const trk = await getPersonalEventTrackingAction(event.id);
      if (trk) setPersonalTracking(trk);
      setRefreshingPersonal(false);
    };

    const openedFormatted = personalTracking?.openedAt
      ? new Date(personalTracking.openedAt).toLocaleString("fr-FR", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

    return (
      <div className="max-w-2xl mx-auto w-full space-y-5 animate-in fade-in duration-300">
        {isPendingPayment && <PendingPaymentBanner eventId={event.id} />}

        {/* Carte principale + Partage direct 1-à-1 */}
        <section className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-5 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#8f6f33] bg-[#faf7f2] border border-[#eadfca] px-2.5 py-1 rounded-full">
                <Heart size={11} className="fill-[#b8924a] text-[#b8924a]" />
                {label}
              </span>
              <h1 className="font-serif text-2xl sm:text-3xl text-gray-900 mt-2 leading-tight break-words">
                {event.name}
              </h1>
            </div>
          </div>

          {isPendingPayment ? (
            <p className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-900">
              Votre lien privé s&apos;activera automatiquement dès validation de votre paiement.
            </p>
          ) : (
            <div className="space-y-2.5">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(waIntro)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-5 rounded-2xl bg-[#25D366] hover:bg-[#1fb858] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <MessageCircle size={17} />
                Envoyer sur WhatsApp
              </a>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyPersonal}
                  className="py-3 px-4 rounded-2xl bg-[#faf7f2] border border-[#eadfca] hover:bg-[#f2e8d5] text-[#2b1f14] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} className="text-[#8f6f33]" />}
                  {copiedLink ? "Lien copié ✓" : "Copier le lien"}
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                  className="py-3 px-4 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Eye size={14} /> Voir ma carte
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Suivi simple 1-à-1 : Ouvert / Lu + Réaction + Petit mot */}
        {!isPendingPayment && (
          <section className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-xl text-gray-900">Suivi de votre {label.toLowerCase()}</h2>
              <button
                type="button"
                onClick={handleRefreshPersonal}
                disabled={refreshingPersonal}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#8f6f33] hover:underline cursor-pointer"
              >
                <RefreshCw size={13} className={refreshingPersonal ? "animate-spin" : ""} />
                Actualiser
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Statut d'ouverture */}
              <div
                className={`rounded-2xl border p-4 ${
                  openedFormatted ? "bg-emerald-50/70 border-emerald-200" : "bg-gray-50 border-gray-200"
                }`}
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Lecture</p>
                {openedFormatted ? (
                  <div className="mt-1.5 space-y-0.5">
                    <p className="text-sm font-bold text-emerald-800 flex items-center gap-1.5">
                      <Check size={15} /> Ouvert le {openedFormatted}
                    </p>
                    {(personalTracking?.openCount || 0) > 1 && (
                      <p className="text-[11px] text-emerald-700/80">
                        Relu {personalTracking?.openCount} fois
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-gray-600 mt-1.5 flex items-center gap-1.5">
                    <Clock size={14} className="text-gray-400" /> En attente d&apos;ouverture
                  </p>
                )}
              </div>

              {/* Réaction 1 clic */}
              <div
                className={`rounded-2xl border p-4 ${
                  personalTracking?.reaction ? "bg-[#faf7f2] border-[#d9c08c]" : "bg-gray-50 border-gray-200"
                }`}
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Réaction</p>
                {personalTracking?.reaction ? (
                  <p className="text-sm font-bold text-gray-950 mt-1.5">{personalTracking.reaction}</p>
                ) : (
                  <p className="text-sm text-gray-500 mt-1.5">Pas encore de réaction</p>
                )}
              </div>
            </div>

            {/* Petit mot de retour si laissé par le destinataire */}
            {personalTracking?.replyNote && (
              <div className="rounded-2xl border border-[#d9c08c]/60 bg-[#fbf7f0] p-4 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8f6f33]">Petit mot reçu</p>
                <p className="font-serif italic text-base text-gray-900">« {personalTracking.replyNote} »</p>
              </div>
            )}
          </section>
        )}

        {/* Bouton créer une autre carte */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1 pb-4">
          <Link
            href="/dashboard/new"
            style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-bold"
          >
            <Plus size={14} /> Créer une autre carte ou invitation
          </Link>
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

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5 sm:space-y-6 animate-in fade-in duration-300">
      {event.status === "pending_payment" && <PendingPaymentBanner eventId={event.id} />}
      {/* Détails */}
      <section className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-5 sm:p-7">
        <p className="text-[11px] uppercase tracking-[0.25em] text-[#8f6f33]">{event.type}</p>
        <h1 className="font-serif text-2xl sm:text-4xl text-gray-900 mt-1 leading-tight break-words">{event.name}</h1>
        <div className="mt-3 space-y-1.5 text-sm text-gray-700">
          {when && (
            <p className="flex items-center gap-2 first-letter:uppercase">
              <Calendar size={15} className="text-[#b8924a] shrink-0" />
              <span className="first-letter:uppercase">{when}</span>
            </p>
          )}
          {where && (
            <p className="flex items-center gap-2">
              <MapPin size={15} className="text-[#b8924a] shrink-0" />
              <span>{where}</span>
            </p>
          )}
        </div>
        {event.status === "pending_payment" ? (
          <p className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-gray-100 border border-gray-200 px-4 py-2.5 text-xs font-medium text-gray-600">
            L&apos;aperçu et le partage invités se débloqueront automatiquement dès validation de votre paiement.
          </p>
        ) : (
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-black px-5 py-2.5 text-xs font-bold text-[#f0d999] hover:bg-neutral-800"
          >
            <Eye size={15} /> Voir l&apos;invitation
          </a>
        )}
      </section>

      {/* Partage (affiché uniquement une fois l'invitation payée et active) */}
      {event.status !== "pending_payment" && (
        <WhatsAppShareWidget
          eventId={event.id}
          eventName={event.name}
          eventType={event.type}
          date={event.date}
          time={event.time}
          location={event.location}
          modelId={event.invitationModelId}
          shareUrl={shareUrl}
        />
      )}

      {/* Réponses & Messages */}
      <section className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-5 sm:p-7 space-y-4">
        <Link href={`/dashboard/events/${event.id}/invitations`} className="group block">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl sm:text-2xl text-gray-900">Invités &amp; Réponses</h2>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#8f6f33]">
              Gérer <ChevronRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-100 py-3">
              <p className="text-2xl sm:text-3xl font-bold text-emerald-800 tabular-nums">{stats.confirmedPersons}</p>
              <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">Présents</p>
            </div>
            <div className="rounded-2xl bg-amber-50 border border-amber-100 py-3">
              <p className="text-2xl sm:text-3xl font-bold text-amber-800 tabular-nums">{stats.pending}</p>
              <p className="text-[11px] font-semibold text-amber-700 mt-0.5">En attente</p>
            </div>
            <div className="rounded-2xl bg-rose-50 border border-rose-100 py-3">
              <p className="text-2xl sm:text-3xl font-bold text-rose-800 tabular-nums">{stats.declined}</p>
              <p className="text-[11px] font-semibold text-rose-700 mt-0.5">Absents</p>
            </div>
          </div>
        </Link>

        {stats.messages > 0 && (
          <Link
            href={`/dashboard/events/${event.id}/invitations?tab=messages`}
            className="flex items-center justify-between gap-3 pt-3 border-t border-gray-100 text-xs font-semibold text-gray-800 hover:text-[#8f6f33] transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Heart size={14} className="text-[#b8924a]" />
              <span>
                {stats.messages} vœu{stats.messages > 1 ? "x" : ""} reçu{stats.messages > 1 ? "s" : ""} · Remercier en 1 envoi
              </span>
            </span>
            <ChevronRight size={15} className="text-gray-400" />
          </Link>
        )}
      </section>

      {/* Outils offerts : Budget Planner & Agenda */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[11px] uppercase tracking-[0.22em] font-bold text-[#8f6f33] flex items-center gap-1.5">
            <Sparkles size={12} /> Outils d&apos;organisation offerts
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Carte Budget Planner */}
          <Link
            href={`/dashboard/events/${event.id}/budget`}
            className="group bg-white rounded-3xl border border-gray-200/80 shadow-sm p-5 hover:border-[#b8924a]/60 transition-all flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center shrink-0">
                <Wallet size={19} />
              </div>
              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#8f6f33]">
                Ouvrir <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>

            <div>
              <h3 className="font-serif text-xl text-gray-900">Budget Planner</h3>
              {toolsSummary.budgetTotal > 0 ? (
                <div className="mt-1.5 space-y-1.5">
                  <p className="text-xs text-gray-600">
                    Restant :{" "}
                    <strong className={toolsSummary.budgetTotal - toolsSummary.budgetSpent < 0 ? "text-rose-700" : "text-emerald-700"}>
                      {Math.round(toolsSummary.budgetTotal - toolsSummary.budgetSpent)
                        .toString()
                        .replace(/\B(?=(\d{3})+(?!\d))/g, " ")}{" "}
                      FCFA
                    </strong>
                  </p>
                  <div className="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#b8924a]"
                      style={{
                        width: `${Math.min(100, Math.round((toolsSummary.budgetSpent / toolsSummary.budgetTotal) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-gray-500 mt-1">
                  Définissez votre budget et déduisez vos dépenses en temps réel.
                </p>
              )}
            </div>
          </Link>

          {/* Carte Agenda */}
          <Link
            href={`/dashboard/events/${event.id}/agenda`}
            className="group bg-white rounded-3xl border border-gray-200/80 shadow-sm p-5 hover:border-[#b8924a]/60 transition-all flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center shrink-0">
                <CalendarDays size={19} />
              </div>
              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#8f6f33]">
                Ouvrir <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>

            <div>
              <h3 className="font-serif text-xl text-gray-900">Mon Agenda</h3>
              {toolsSummary.agendaCount > 0 ? (
                <p className="text-xs text-gray-600 mt-1 truncate">
                  <strong className="text-gray-900">
                    {toolsSummary.agendaDone}/{toolsSummary.agendaCount}
                  </strong>{" "}
                  étapes · {toolsSummary.nextAgendaTitle || "Tout est prêt ✓"}
                </p>
              ) : (
                <p className="text-xs text-gray-500 mt-1">
                  Programmez vos rendez-vous et le déroulé du Jour J.
                </p>
              )}
            </div>
          </Link>
        </div>
      </section>

      {/* Support */}
      <div className="flex justify-center pt-1 pb-4">
        <ContactSupportButton audience="client" label="Contacter le support" fullWidth={false} className="!gap-2 px-5 py-2.5 rounded-full border border-gray-200 bg-white hover:!bg-white hover:!text-black hover:border-[#b8924a]/50" />
      </div>
    </div>
  );
}
