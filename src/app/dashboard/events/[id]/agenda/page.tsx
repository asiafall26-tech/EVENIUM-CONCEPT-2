"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEvents } from "@/store/EventsContext";
import {
  getEventAgendaAction,
  saveEventAgendaAction,
  type AgendaItem,
  type AgendaTag,
  type EventAgendaInfo,
} from "@/app/actions/agendaActions";

/* Palette (en styles directs : les fonds sombres restent visibles quel que soit le CSS chargé) */
const C = {
  ink: "#1d120a",
  brown: "#5a4632",
  muted: "#8a7a66",
  gold: "#b8924a",
  goldDeep: "#8f6f33",
  goldLight: "#f0d999",
  ivory: "#fbf7f0",
  line: "#ece2d0",
  velvet: "radial-gradient(110% 120% at 0% 0%, rgba(201,164,94,0.24) 0%, transparent 50%), linear-gradient(150deg, #2a1c10 0%, #1a110a 55%, #120b06 100%)",
  goldFoil: "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 50%, #d4af57 100%)",
};

type AgendaView = "todo" | "jour-j" | "all";

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

const TAGS: Record<AgendaTag, string> = {
  "jour-j": "Jour J",
  rdv: "Rendez-vous",
  preparatif: "Préparatif",
};

const SUGGESTIONS: { title: string; tag: AgendaTag }[] = [
  { title: "Visite de la salle", tag: "rdv" },
  { title: "Essayage de la tenue", tag: "rdv" },
  { title: "Dégustation traiteur", tag: "rdv" },
  { title: "Rendez-vous photographe", tag: "rdv" },
  { title: "Envoyer les invitations", tag: "preparatif" },
  { title: "Confirmer la décoration", tag: "preparatif" },
];

function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseIsoDate(s?: string): Date | null {
  if (!s || s === "À définir") return null;
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00` : s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const normalizeIso = (s?: string) => {
  const d = parseIsoDate(s);
  return d ? toIsoDate(d) : "";
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function formatLongDate(iso: string, withYear = false) {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  return capitalize(d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}) }));
}

const formatTime = (t?: string) => (t ? t.slice(0, 5).replace(":", "h") : "");

function daysUntil(iso?: string): number | null {
  const d = parseIsoDate(iso);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

const newId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export default function EventAgendaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { events } = useEvents();

  const [event, setEvent] = useState<EventAgendaInfo | null>(null);
  const [items, setItems] = useState<AgendaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [calMonth, setCalMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [view, setView] = useState<AgendaView>("todo");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", date: toIsoDate(new Date()), time: "", location: "", note: "", tag: "preparatif" as AgendaTag });

  useEffect(() => {
    let cancelled = false;
    getEventAgendaAction(id).then((res) => {
      if (cancelled) return;
      const ev: EventAgendaInfo | null = res.success && res.event
        ? res.event
        : (() => {
            const m = events.find((e) => e.id === id);
            return m ? { id: m.id, name: m.name, type: m.type, date: m.date, time: m.time, location: m.location } : null;
          })();
      if (ev) {
        setEvent(ev);
        const d = parseIsoDate(ev.date);
        if (d) setCalMonth(new Date(d.getFullYear(), d.getMonth(), 1));
      }
      if (res.success) setItems(res.items || []);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const eventDayIso = useMemo(() => normalizeIso(event?.date), [event?.date]);
  const inDays = useMemo(() => daysUntil(event?.date), [event?.date]);
  const todayIso = toIsoDate(new Date());

  const datesWithItems = useMemo(() => {
    const s = new Set<string>();
    items.forEach((it) => it.date && s.add(it.date));
    return s;
  }, [items]);

  const doneCount = items.filter((i) => i.done).length;
  const progress = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  const groups = useMemo(() => {
    const list = [...items]
      .filter((it) => {
        if (selectedDay) return it.date === selectedDay;
        if (view === "jour-j") return it.tag === "jour-j" || (!!eventDayIso && it.date === eventDayIso);
        if (view === "todo") return !it.done;
        return true;
      })
      .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.time || "99:99").localeCompare(b.time || "99:99"));
    const out: { date: string; items: AgendaItem[] }[] = [];
    list.forEach((it) => {
      const key = it.date || "";
      const g = out.find((x) => x.date === key);
      if (g) g.items.push(it);
      else out.push({ date: key, items: [it] });
    });
    return out;
  }, [items, selectedDay, view, eventDayIso]);

  const calendarDays = useMemo(() => {
    const y = calMonth.getFullYear();
    const m = calMonth.getMonth();
    const offset = (new Date(y, m, 1).getDay() + 6) % 7;
    const count = new Date(y, m + 1, 0).getDate();
    const cells: ({ iso: string; day: number } | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= count; d++) cells.push({ iso: toIsoDate(new Date(y, m, d)), day: d });
    return cells;
  }, [calMonth]);

  const persist = async (next: AgendaItem[]) => {
    setItems(next);
    setSaving(true);
    const res = await saveEventAgendaAction(id, next);
    setSaving(false);
    if (!res.success) alert("Impossible d'enregistrer : " + (res.error || "erreur inconnue"));
  };

  const openAdd = (preset?: Partial<typeof form>) => {
    setEditingId(null);
    const date = preset?.date || selectedDay || toIsoDate(new Date());
    setForm({
      title: "",
      time: "",
      location: "",
      note: "",
      tag: eventDayIso && date === eventDayIso ? "jour-j" : "preparatif",
      ...preset,
      date,
    });
    setSheetOpen(true);
  };

  const openEdit = (it: AgendaItem) => {
    setEditingId(it.id);
    setForm({ title: it.title, date: it.date || eventDayIso || todayIso, time: it.time || "", location: it.location || "", note: it.note || "", tag: it.tag });
    setSheetOpen(true);
  };

  const saveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.date) return;
    const clean = { title: form.title.trim(), date: form.date, time: form.time, location: form.location.trim(), note: form.note.trim(), tag: form.tag };
    const next = editingId
      ? items.map((it) => (it.id === editingId ? { ...it, ...clean } : it))
      : [...items, { id: newId(), ...clean, done: false }];
    setSheetOpen(false);
    await persist(next);
  };

  const toggleDone = (itemId: string) => persist(items.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it)));

  const removeItem = async () => {
    if (!editingId || !confirm("Retirer cette étape de votre agenda ?")) return;
    const target = editingId;
    setSheetOpen(false);
    await persist(items.filter((it) => it.id !== target));
  };

  const seedDayOf = async () => {
    const date = eventDayIso || todayIso;
    const loc = event?.location && event.location !== "À définir" ? event.location : "";
    const welcome = event?.time && event.time !== "À définir" ? event.time.slice(0, 5) : "16:30";
    const seed: AgendaItem[] = [
      { id: newId(), title: "Mise en place et arrivée des prestataires", date, time: "14:00", location: loc, note: "Décoration, son, installation", tag: "jour-j", done: false },
      { id: newId(), title: "Accueil des invités", date, time: welcome, location: loc, note: "", tag: "jour-j", done: false },
      { id: newId(), title: "Réception", date, time: "19:00", location: loc, note: "", tag: "jour-j", done: false },
    ];
    setView("all");
    await persist([...items, ...seed]);
  };

  if (loading) {
    return (
      <div className="flex h-[60vh] w-full flex-col items-center justify-center gap-3">
        <Loader2 size={26} className="animate-spin" style={{ color: C.gold }} />
        <p style={{ fontSize: 13, color: C.muted }}>Chargement de votre agenda…</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <CalendarIcon size={32} className="mx-auto" style={{ color: C.gold }} />
        <h2 className="font-serif text-2xl" style={{ color: C.ink }}>Événement introuvable</h2>
        <Link href="/dashboard" className="inline-flex px-5 py-2.5 rounded-full text-xs font-bold" style={{ background: C.ink, color: C.goldLight }}>
          Retour à mes invitations
        </Link>
      </div>
    );
  }

  const monthLabel = capitalize(calMonth.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }));
  const location = event.location && event.location !== "À définir" ? event.location : "";
  const time = event.time && event.time !== "À définir" ? formatTime(event.time) : "";

  return (
    <div className="max-w-5xl mx-auto w-full pb-16 animate-in fade-in duration-300">
      {/* En-tête */}
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/dashboard/events/${event.id}`}
            className="inline-flex items-center gap-1.5 truncate max-w-full hover:underline"
            style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: C.goldDeep }}
          >
            <ArrowLeft size={12} /> {event.name}
          </Link>
          <h1 className="font-serif mt-1" style={{ fontSize: "clamp(2rem, 5vw, 2.75rem)", lineHeight: 1.05, color: C.ink }}>
            Mon <span className="font-script" style={{ color: C.gold, fontSize: "1.15em" }}>agenda</span>
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {saving && <Loader2 size={16} className="animate-spin" style={{ color: C.gold }} aria-label="Enregistrement" />}
          <button
            type="button"
            onClick={() => openAdd()}
            className="hidden sm:inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-transform active:scale-95 cursor-pointer"
            style={{ background: C.ink, color: C.goldLight, boxShadow: "0 10px 24px -14px rgba(29,18,10,0.8)" }}
          >
            <Plus size={16} /> Ajouter une étape
          </button>
        </div>
      </header>

      {/* Compte à rebours */}
      <section
        className="relative overflow-hidden mt-5"
        style={{ background: C.velvet, borderRadius: 28, border: "1px solid rgba(201,164,94,0.35)", boxShadow: "0 30px 60px -36px rgba(18,11,6,0.9)" }}
      >
        <div aria-hidden className="absolute inset-3 pointer-events-none" style={{ border: "1px solid rgba(201,164,94,0.16)", borderRadius: 20 }} />
        <div className="relative px-6 py-7 sm:px-10 sm:py-9 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-10">
          <div className="text-center sm:text-left shrink-0">
            <p style={{ fontSize: 11, letterSpacing: "0.28em", textTransform: "uppercase", color: "rgba(240,217,153,0.85)" }}>Cap sur le jour J</p>
            {inDays === null ? (
              <p className="font-serif mt-2" style={{ fontSize: "2rem", color: "#fbf6ec" }}>Date à définir</p>
            ) : inDays > 0 ? (
              <p className="mt-1 flex items-baseline justify-center sm:justify-start gap-2.5">
                <span
                  className="font-serif"
                  style={{ fontSize: "clamp(4rem, 12vw, 5.5rem)", lineHeight: 0.95, fontVariantNumeric: "lining-nums", background: C.goldFoil, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}
                >
                  {inDays}
                </span>
                <span className="font-serif" style={{ fontSize: "1.5rem", color: "#fbf6ec" }}>jour{inDays > 1 ? "s" : ""}</span>
              </p>
            ) : (
              <p className="font-script mt-1" style={{ fontSize: "3.2rem", lineHeight: 1.1, color: C.goldLight }}>
                {inDays === 0 ? "C'est aujourd'hui" : "C'était beau"}
              </p>
            )}
          </div>

          <div className="hidden sm:block self-stretch" style={{ width: 1, background: "rgba(201,164,94,0.25)" }} />

          <div className="flex-1 min-w-0 text-center sm:text-left">
            {eventDayIso && (
              <p className="font-serif" style={{ fontSize: "clamp(1.35rem, 3vw, 1.7rem)", color: "#fbf6ec", lineHeight: 1.2 }}>
                {formatLongDate(eventDayIso, true)}
              </p>
            )}
            {(time || location) && (
              <p className="mt-1.5 flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1" style={{ fontSize: 14, color: "rgba(251,246,236,0.72)" }}>
                {time && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={14} style={{ color: C.goldLight }} /> {time}
                  </span>
                )}
                {location && (
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <MapPin size={14} style={{ color: C.goldLight }} /> <span className="truncate">{location}</span>
                  </span>
                )}
              </p>
            )}
            {items.length > 0 && (
              <div className="mt-4 max-w-sm mx-auto sm:mx-0">
                <div className="flex items-center justify-between" style={{ fontSize: 12.5, color: "rgba(251,246,236,0.7)" }}>
                  <span>
                    {doneCount} étape{doneCount > 1 ? "s" : ""} faite{doneCount > 1 ? "s" : ""} sur {items.length}
                  </span>
                  <span style={{ color: C.goldLight, fontWeight: 600 }}>{progress}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden" style={{ borderRadius: 99, background: "rgba(255,255,255,0.1)" }}>
                  <div style={{ width: `${progress}%`, height: "100%", borderRadius: 99, background: C.goldFoil, transition: "width 500ms ease" }} />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mt-7 grid gap-7 lg:grid-cols-[320px_1fr] items-start">
        {/* Calendrier */}
        <aside className="p-5 lg:sticky lg:top-24" style={{ borderRadius: 24, background: "#fff", border: `1px solid ${C.line}` }}>
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Mois précédent"
              onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
              className="flex items-center justify-center rounded-full cursor-pointer hover:bg-[#f5eee1]"
              style={{ width: 34, height: 34, color: C.brown }}
            >
              <ChevronLeft size={17} />
            </button>
            <span className="font-serif" style={{ fontSize: "1.2rem", color: C.ink }}>{monthLabel}</span>
            <button
              type="button"
              aria-label="Mois suivant"
              onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
              className="flex items-center justify-center rounded-full cursor-pointer hover:bg-[#f5eee1]"
              style={{ width: 34, height: 34, color: C.brown }}
            >
              <ChevronRight size={17} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 text-center" style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", color: "#b3a48d" }}>
            {WEEKDAYS.map((d, i) => (
              <span key={i} className="py-1.5">{d}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center">
            {calendarDays.map((cell, i) => {
              if (!cell) return <span key={i} />;
              const isEventDay = cell.iso === eventDayIso;
              const isSelected = cell.iso === selectedDay;
              const isToday = cell.iso === todayIso;
              const hasItems = datesWithItems.has(cell.iso);
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDay((prev) => (prev === cell.iso ? null : cell.iso))}
                  className="relative mx-auto flex flex-col items-center justify-center transition-colors cursor-pointer"
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 99,
                    fontSize: 14,
                    fontWeight: isEventDay || isSelected || isToday ? 700 : 500,
                    fontVariantNumeric: "lining-nums",
                    background: isSelected ? C.ink : isEventDay ? C.goldFoil : "transparent",
                    color: isSelected ? C.goldLight : isEventDay ? C.ink : C.brown,
                    boxShadow: isToday && !isSelected && !isEventDay ? `inset 0 0 0 1.5px ${C.gold}` : "none",
                  }}
                >
                  {cell.day}
                  {hasItems && (
                    <span
                      className="absolute"
                      style={{ bottom: 4, width: 4, height: 4, borderRadius: 99, background: isSelected ? C.goldLight : isEventDay ? C.ink : C.gold }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-3 flex items-center justify-between gap-2" style={{ borderTop: `1px solid ${C.line}`, fontSize: 12.5, color: C.muted }}>
            <span className="inline-flex items-center gap-1.5">
              <span style={{ width: 10, height: 10, borderRadius: 99, background: C.goldFoil }} /> Jour J
            </span>
            {eventDayIso && (
              <button
                type="button"
                onClick={() => {
                  const d = parseIsoDate(eventDayIso);
                  if (d) setCalMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                  setSelectedDay(eventDayIso);
                }}
                className="font-semibold hover:underline cursor-pointer"
                style={{ color: C.goldDeep }}
              >
                Voir le jour J
              </button>
            )}
          </div>
        </aside>

        {/* Programme */}
        <section className="min-w-0">
          {selectedDay ? (
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-serif" style={{ fontSize: "1.45rem", color: C.ink }}>{formatLongDate(selectedDay)}</h2>
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 cursor-pointer"
                style={{ fontSize: 13, background: "#f1e8d8", color: C.brown }}
              >
                Tout voir <X size={13} />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 p-1" style={{ borderRadius: 16, background: "#f1e8d8" }}>
              {(
                [
                  { id: "todo", label: "À faire" },
                  { id: "jour-j", label: "Jour J" },
                  { id: "all", label: "Tout" },
                ] as { id: AgendaView; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setView(t.id)}
                  className="py-2.5 font-semibold transition-all cursor-pointer"
                  style={{
                    borderRadius: 12,
                    fontSize: 14,
                    background: view === t.id ? "#fff" : "transparent",
                    color: view === t.id ? C.ink : C.muted,
                    boxShadow: view === t.id ? "0 2px 8px -4px rgba(29,18,10,0.3)" : "none",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {groups.length > 0 ? (
            <div className="mt-6 space-y-7">
              {groups.map((g) => {
                const d = parseIsoDate(g.date);
                const isDayOf = g.date === eventDayIso;
                return (
                  <div key={g.date || "sans-date"} className="flex gap-4">
                    {/* Pastille date */}
                    <div className="shrink-0 w-14 text-center pt-1">
                      {d ? (
                        <>
                          <span className="block" style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: isDayOf ? C.goldDeep : C.muted }}>
                            {d.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}
                          </span>
                          <span className="block font-serif" style={{ fontSize: "2.1rem", lineHeight: 1, color: isDayOf ? C.gold : C.ink, fontVariantNumeric: "lining-nums" }}>
                            {d.getDate()}
                          </span>
                          <span className="block" style={{ fontSize: 11.5, color: C.muted }}>
                            {d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")}
                          </span>
                        </>
                      ) : (
                        <span style={{ fontSize: 12, color: C.muted }}>Sans date</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-2.5">
                      {isDayOf && (
                        <span
                          className="inline-flex items-center gap-1.5 px-3 py-1"
                          style={{ borderRadius: 99, background: C.goldFoil, color: C.ink, fontSize: 11, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase" }}
                        >
                          <Sparkles size={11} /> Le jour J
                        </span>
                      )}
                      {g.items.map((it) => (
                        <article
                          key={it.id}
                          className="flex items-start gap-3 p-4 transition-all"
                          style={{
                            borderRadius: 20,
                            background: "#fff",
                            border: `1px solid ${isDayOf && !it.done ? "rgba(184,146,74,0.45)" : C.line}`,
                            opacity: it.done ? 0.6 : 1,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => toggleDone(it.id)}
                            aria-label={it.done ? "Marquer à faire" : "Marquer comme fait"}
                            className="shrink-0 mt-0.5 flex items-center justify-center transition-all active:scale-90 cursor-pointer"
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 99,
                              background: it.done ? C.goldFoil : "#fff",
                              border: it.done ? "none" : "1.5px solid #d9c9ad",
                              color: it.done ? C.ink : "transparent",
                            }}
                          >
                            <Check size={15} strokeWidth={2.8} />
                          </button>

                          <button type="button" onClick={() => openEdit(it)} className="flex-1 min-w-0 text-left cursor-pointer">
                            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1" style={{ fontSize: 12.5, color: C.goldDeep, fontWeight: 600 }}>
                              {it.time && (
                                <span className="inline-flex items-center gap-1" style={{ fontVariantNumeric: "tabular-nums" }}>
                                  <Clock size={12} /> {formatTime(it.time)}
                                </span>
                              )}
                              <span style={{ color: C.muted, fontWeight: 500 }}>{TAGS[it.tag] || TAGS.preparatif}</span>
                            </span>
                            <span
                              className="block mt-0.5"
                              style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.3, color: C.ink, textDecoration: it.done ? "line-through" : "none" }}
                            >
                              {it.title}
                            </span>
                            {it.location && (
                              <span className="mt-1 flex items-center gap-1.5 min-w-0" style={{ fontSize: 13, color: C.brown }}>
                                <MapPin size={13} style={{ color: C.gold }} className="shrink-0" />
                                <span className="truncate">{it.location}</span>
                              </span>
                            )}
                            {it.note && (
                              <span className="block mt-1" style={{ fontSize: 13, color: C.muted, lineHeight: 1.45 }}>
                                {it.note}
                              </span>
                            )}
                          </button>
                        </article>
                      ))}
                      <button
                        type="button"
                        onClick={() => openAdd({ date: g.date || undefined })}
                        className="inline-flex items-center gap-1.5 px-1 cursor-pointer hover:underline"
                        style={{ fontSize: 13, color: C.goldDeep, fontWeight: 600 }}
                      >
                        <Plus size={14} /> Ajouter ce jour-là
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-6 px-6 py-9 text-center" style={{ borderRadius: 24, border: "1px dashed rgba(184,146,74,0.45)", background: "rgba(255,255,255,0.6)" }}>
              <p className="font-serif" style={{ fontSize: "1.35rem", color: C.ink }}>
                {selectedDay ? "Rien de prévu ce jour-là" : items.length === 0 ? "Votre agenda est vide" : view === "todo" ? "Tout est fait, bravo" : "Rien à afficher ici"}
              </p>
              <p className="mx-auto mt-1.5" style={{ fontSize: 13.5, color: C.muted, maxWidth: 340 }}>
                {items.length === 0 ? "Notez vos rendez-vous et le déroulé de la journée." : "Ajoutez une étape quand vous voulez."}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openAdd({ date: selectedDay || undefined })}
                  className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold cursor-pointer"
                  style={{ background: C.ink, color: C.goldLight }}
                >
                  <Plus size={15} /> Ajouter une étape
                </button>
                {items.length === 0 && !selectedDay && (
                  <button
                    type="button"
                    onClick={seedDayOf}
                    className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold cursor-pointer"
                    style={{ background: "#fff", color: C.goldDeep, border: "1px solid rgba(184,146,74,0.45)" }}
                  >
                    <Sparkles size={14} /> Préparer le jour J
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Idées d'étapes */}
          {!selectedDay && (
            <div className="mt-8">
              <p style={{ fontSize: 11, letterSpacing: "0.22em", textTransform: "uppercase", color: C.goldDeep, fontWeight: 600 }}>Idées</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {SUGGESTIONS.filter((s) => !items.some((it) => it.title === s.title)).map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => openAdd({ title: s.title, tag: s.tag })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 transition-colors cursor-pointer hover:border-[#b8924a]"
                    style={{ borderRadius: 99, background: "#fff", border: `1px solid ${C.line}`, fontSize: 13.5, color: C.brown }}
                  >
                    <Plus size={13} style={{ color: C.gold }} /> {s.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bouton flottant mobile */}
      <button
        type="button"
        onClick={() => openAdd()}
        aria-label="Ajouter une étape"
        className="sm:hidden fixed z-[60] right-5 flex items-center justify-center active:scale-95 cursor-pointer"
        style={{
          bottom: "calc(5.5rem + env(safe-area-inset-bottom))",
          width: 58,
          height: 58,
          borderRadius: 99,
          background: C.ink,
          color: C.goldLight,
          border: "1px solid rgba(201,164,94,0.5)",
          boxShadow: "0 16px 30px -12px rgba(29,18,10,0.75)",
        }}
      >
        <Plus size={24} />
      </button>

      {/* Feuille d'ajout / modification */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
          style={{ background: "rgba(18,11,6,0.55)", backdropFilter: "blur(4px)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSheetOpen(false);
          }}
        >
          <form
            onSubmit={saveForm}
            className="w-full sm:max-w-md max-h-[92svh] overflow-y-auto sm:!rounded-[28px] animate-in slide-in-from-bottom-6 duration-200"
            style={{ background: C.ivory, borderRadius: "28px 28px 0 0", boxShadow: "0 -20px 60px -20px rgba(18,11,6,0.5)" }}
          >
            <div className="sm:hidden mx-auto mt-2.5" style={{ width: 40, height: 4, borderRadius: 99, background: "#dccbb0" }} />
            <div className="flex items-center justify-between px-6 pt-4">
              <h2 className="font-serif" style={{ fontSize: "1.45rem", color: C.ink }}>{editingId ? "Modifier l'étape" : "Nouvelle étape"}</h2>
              <button type="button" onClick={() => setSheetOpen(false)} aria-label="Fermer" className="p-2 -mr-2 rounded-full cursor-pointer" style={{ color: C.muted }}>
                <X size={20} />
              </button>
            </div>

            <div className="px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4">
              <input
                autoFocus={!form.title}
                required
                placeholder="Ex : Essayage de la tenue"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full bg-transparent font-serif outline-none pb-2"
                style={{ fontSize: "1.6rem", color: C.ink, borderBottom: `1px solid ${C.line}` }}
                aria-label="Titre de l'étape"
              />

              <div className="grid grid-cols-3 gap-1 p-1" style={{ borderRadius: 16, background: "#f1e8d8" }}>
                {(["rdv", "preparatif", "jour-j"] as AgendaTag[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm({ ...form, tag: t, ...(t === "jour-j" && eventDayIso ? { date: eventDayIso } : {}) })}
                    className="py-2.5 font-semibold transition-all cursor-pointer"
                    style={{
                      borderRadius: 12,
                      fontSize: 13,
                      background: form.tag === t ? "#fff" : "transparent",
                      color: form.tag === t ? C.ink : C.muted,
                      boxShadow: form.tag === t ? "0 2px 8px -4px rgba(29,18,10,0.3)" : "none",
                    }}
                  >
                    {TAGS[t]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-[1fr_auto] gap-2">
                <label className="block">
                  <span style={{ fontSize: 12, fontWeight: 600, color: C.brown }}>Date</span>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="mt-1.5 w-full px-3 py-2.5 outline-none"
                    style={{ borderRadius: 14, background: "#fff", border: `1px solid ${C.line}`, fontSize: 15, color: C.ink }}
                  />
                </label>
                <label className="block">
                  <span style={{ fontSize: 12, fontWeight: 600, color: C.brown }}>Heure</span>
                  <input
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className="mt-1.5 w-full px-3 py-2.5 outline-none"
                    style={{ borderRadius: 14, background: "#fff", border: `1px solid ${C.line}`, fontSize: 15, color: C.ink }}
                  />
                </label>
              </div>

              <label className="block">
                <span style={{ fontSize: 12, fontWeight: 600, color: C.brown }}>Lieu</span>
                <input
                  placeholder="Facultatif"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="mt-1.5 w-full px-4 py-2.5 outline-none"
                  style={{ borderRadius: 14, background: "#fff", border: `1px solid ${C.line}`, fontSize: 16, color: C.ink }}
                />
              </label>

              <label className="block">
                <span style={{ fontSize: 12, fontWeight: 600, color: C.brown }}>Note</span>
                <textarea
                  rows={2}
                  placeholder="Facultatif"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="mt-1.5 w-full px-4 py-2.5 outline-none resize-none"
                  style={{ borderRadius: 14, background: "#fff", border: `1px solid ${C.line}`, fontSize: 16, color: C.ink }}
                />
              </label>

              <div className="flex items-center gap-2 pt-1">
                {editingId && (
                  <button
                    type="button"
                    onClick={removeItem}
                    aria-label="Supprimer l'étape"
                    className="flex items-center justify-center cursor-pointer"
                    style={{ width: 50, height: 50, borderRadius: 16, border: "1px solid #f0d4cf", color: "#c0392b", background: "#fff" }}
                  >
                    <Trash2 size={18} />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!form.title.trim() || !form.date}
                  className="flex-1 font-semibold disabled:opacity-40 cursor-pointer active:scale-[0.98]"
                  style={{ height: 50, borderRadius: 16, background: C.ink, color: C.goldLight, fontSize: 15 }}
                >
                  {editingId ? "Enregistrer" : "Ajouter"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
