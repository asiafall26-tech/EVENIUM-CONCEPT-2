"use client";

import { notFound } from "next/navigation";
import Link from "next/link";
import { Calendar, MapPin, Eye, ChevronRight, Heart } from "lucide-react";
import { use, useState, useEffect } from "react";
import { useEvents } from "@/store/EventsContext";
import { createClient } from "@/utils/supabase/client";
import WhatsAppShareWidget from "@/components/invitations/WhatsAppShareWidget";
import { ContactSupportButton } from "@/components/ContactSupportButton";
import { extractGroupAndWish } from "@/lib/guestImportUtils";
import { getWishRepliesAction } from "@/app/actions/wishReplies";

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

  const event = eventFromContext || directEvent;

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

  // Réponses et messages des invités
  useEffect(() => {
    if (!event) return;
    Promise.all([
      supabase
        .from("guests")
        .select("id, statut_rsvp, nombre_accompagnants, message")
        .eq("event_id", id),
      getWishRepliesAction(id),
    ]).then(([{ data }, repliesMap]) => {
      if (!data) return;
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

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5 sm:space-y-6 animate-in fade-in duration-300">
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
        <a
          href={shareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-black px-5 py-2.5 text-xs font-bold text-[#f0d999] hover:bg-neutral-800"
        >
          <Eye size={15} /> Voir l&apos;invitation
        </a>
      </section>

      {/* Partage */}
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
                {stats.messages} message{stats.messages > 1 ? "s" : ""} reçu{stats.messages > 1 ? "s" : ""} des invités
              </span>
              {stats.unreplied > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#E53935] text-white text-[10px] font-bold">
                  {stats.unreplied} à répondre
                </span>
              )}
            </span>
            <ChevronRight size={15} className="text-gray-400" />
          </Link>
        )}
      </section>

      {/* Support */}
      <div className="flex justify-center pt-1 pb-4">
        <ContactSupportButton audience="client" label="Contacter le support" fullWidth={false} className="!gap-2 px-5 py-2.5 rounded-full border border-gray-200 bg-white hover:!bg-white hover:!text-black hover:border-[#b8924a]/50" />
      </div>
    </div>
  );
}
