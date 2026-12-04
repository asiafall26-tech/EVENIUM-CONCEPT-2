"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Pencil,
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

type AgendaView = "all" | "jour-j" | "todo";

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

const TAG_META: Record<AgendaTag, { label: string; pill: string }> = {
  "jour-j": { label: "Jour J", pill: "bg-[#b8924a]/15 text-[#8f6f33] border-[#b8924a]/30" },
  rdv: { label: "Rendez-vous", pill: "bg-neutral-900 text-[#f0d999] border-neutral-900" },
  preparatif: { label: "Préparatif", pill: "bg-[#f5eee1] text-[#6d5225] border-[#e6d7bd]" },
};

function toIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIsoDate(s?: string): Date | null {
  if (!s || s === "À définir") return null;
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00` : s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeIso(s?: string): string {
  const d = parseIsoDate(s);
  return d ? toIsoDate(d) : "";
}

function formatDayHeading(iso: string) {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  const txt = d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

function formatTimeLabel(t?: string) {
  if (!t) return "";
  return t.slice(0, 5).replace(":", "h");
}

function daysUntilEvent(iso?: string): number | null {
  const d = parseIsoDate(iso);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86_400_000);
}

export default function EventAgendaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { events } = useEvents();

  const [event, setEvent] = useState<EventAgendaInfo | null>(null);
  const [items, setItems] = useState<AgendaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Vue calendrier & filtres
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [view, setView] = useState<AgendaView>("all");

  // Modale ajout / édition
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    date: toIsoDate(new Date()),
    time: "",
    location: "",
    note: "",
    tag: "preparatif" as AgendaTag,
  });

  useEffect(() => {
    let cancelled = false;
    getEventAgendaAction(id).then((res) => {
      if (cancelled) return;
      if (res.success && res.event) {
        setEvent(res.event);
        setItems(res.items || []);
        const evDate = parseIsoDate(res.event.date);
        if (evDate) {
          setCalMonth(new Date(evDate.getFullYear(), evDate.getMonth(), 1));
        }
      } else {
        const match = events.find((e) => e.id === id);
        if (match) {
          setEvent({
            id: match.id,
            name: match.name,
            type: match.type,
            date: match.date,
            time: match.time,
            location: match.location,
          });
          const evDate = parseIsoDate(match.date);
          if (evDate) setCalMonth(new Date(evDate.getFullYear(), evDate.getMonth(), 1));
        }
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const eventDayIso = useMemo(() => normalizeIso(event?.date), [event?.date]);
  const inDays = useMemo(() => daysUntilEvent(event?.date), [event?.date]);

  // Dates qui contiennent au moins 1 étape
  const datesWithItems = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((it) => {
      if (it.date) map.set(it.date, (map.get(it.date) || 0) + 1);
    });
    return map;
  }, [items]);

  // Tri chronologique + filtres
  const filteredItems = useMemo(() => {
    return [...items]
      .filter((it) => {
        if (selectedDay && it.date !== selectedDay) return false;
        if (view === "jour-j") {
          return it.tag === "jour-j" || (!!eventDayIso && it.date === eventDayIso);
        }
        if (view === "todo") return !it.done;
        return true;
      })
      .sort((a, b) => {
        const dCmp = (a.date || "9999-99-99").localeCompare(b.date || "9999-99-99");
        if (dCmp !== 0) return dCmp;
        return (a.time || "99:99").localeCompare(b.time || "99:99");
      });
  }, [items, selectedDay, view, eventDayIso]);

  // Regroupement par date pour la timeline verticale
  const groupedByDate = useMemo(() => {
    const groups: Array<{ date: string; items: AgendaItem[] }> = [];
    filteredItems.forEach((it) => {
      const key = it.date || "Sans date";
      const existing = groups.find((g) => g.date === key);
      if (existing) existing.items.push(it);
      else groups.push({ date: key, items: [it] });
    });
    return groups;
  }, [filteredItems]);

  const doneCount = useMemo(() => items.filter((i) => i.done).length, [items]);
  const progressPct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  // Grille du calendrier mensuel (lundi → dimanche)
  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // 0 = lundi
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({ iso: toIsoDate(new Date(year, month, day)), day });
    }
    return cells;
  }, [calMonth]);

  const persistItems = async (nextItems: AgendaItem[]) => {
    setItems(nextItems);
    setSaving(true);
    const res = await saveEventAgendaAction(id, nextItems);
    setSaving(false);
    if (!res.success) {
      alert("Impossible d'enregistrer : " + (res.error || "Erreur inconnue"));
    }
  };

  /* ---------- Actions Agenda ---------- */
  const openAddModal = (presetDate?: string, presetTag?: AgendaTag) => {
    setEditingId(null);
    const defaultDate = presetDate || selectedDay || eventDayIso || toIsoDate(new Date());
    setForm({
      title: "",
      date: defaultDate,
      time: "",
      location: "",
      note: "",
      tag: presetTag || (eventDayIso && defaultDate === eventDayIso ? "jour-j" : "preparatif"),
    });
    setModalOpen(true);
  };

  const openEditModal = (it: AgendaItem) => {
    setEditingId(it.id);
    setForm({
      title: it.title,
      date: it.date || eventDayIso || toIsoDate(new Date()),
      time: it.time || "",
      location: it.location || "",
      note: it.note || "",
      tag: it.tag,
    });
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.date) return;

    const nextItems = editingId
      ? items.map((it) =>
          it.id === editingId
            ? {
                ...it,
                title: form.title.trim(),
                date: form.date,
                time: form.time,
                location: form.location.trim(),
                note: form.note.trim(),
                tag: form.tag,
              }
            : it
        )
      : [
          ...items,
          {
            id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
            title: form.title.trim(),
            date: form.date,
            time: form.time,
            location: form.location.trim(),
            note: form.note.trim(),
            tag: form.tag,
            done: false,
          },
        ];

    setModalOpen(false);
    await persistItems(nextItems);
  };

  const handleToggleDone = async (itemId: string) => {
    const next = items.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it));
    await persistItems(next);
  };

  const handleDelete = async (itemId: string) => {
    if (!confirm("Retirer cette étape de votre agenda ?")) return;
    const next = items.filter((it) => it.id !== itemId);
    await persistItems(next);
  };

  const handleSeedDayOfProgram = async () => {
    const targetDate = eventDayIso || toIsoDate(new Date());
    const loc = event?.location && event.location !== "À définir" ? event.location : "";
    const seed: AgendaItem[] = [
      {
        id: `${Date.now()}-1`,
        title: "Mise en place & accueil des prestataires",
        date: targetDate,
        time: "14:00",
        location: loc,
        note: "Vérification décoration, son et installation",
        tag: "jour-j",
        done: false,
      },
      {
        id: `${Date.now()}-2`,
        title: "Accueil des invités",
        date: targetDate,
        time: event?.time && event.time !== "À définir" ? event.time.slice(0, 5) : "16:30",
        location: loc,
        note: "",
        tag: "jour-j",
        done: false,
      },
      {
        id: `${Date.now()}-3`,
        title: "Réception & moment fort",
        date: targetDate,
        time: "19:00",
        location: loc,
        note: "",
        tag: "jour-j",
        done: false,
      },
    ];
    await persistItems([...items, ...seed]);
  };

  const todayIso = toIsoDate(new Date());

  if (loading) {
    return (
      <div className="flex h-[60vh] w-full flex-col items-center justify-center gap-3 text-[#8f6f33]">
        <div className="w-9 h-9 border-2 border-[#b8924a] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-medium text-gray-500">Chargement de votre Agenda...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <CalendarIcon size={32} className="mx-auto text-[#b8924a]" />
        <h2 className="font-serif text-2xl text-gray-900">Événement introuvable</h2>
        <Link href="/dashboard" className="inline-flex px-5 py-2.5 rounded-full bg-black text-[#f0d999] text-xs font-bold">
          Retour à mes invitations
        </Link>
      </div>
    );
  }

  const monthLabel = calMonth.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  return (
    <div className="max-w-5xl mx-auto w-full space-y-5 pb-12 animate-in fade-in duration-200">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link
              href={`/dashboard/events/${event.id}`}
              className="text-[11px] uppercase tracking-[0.22em] text-[#8f6f33] hover:underline truncate"
            >
              ← {event.name}
            </Link>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#b8924a]/15 text-[#8f6f33] text-[10px] font-bold shrink-0">
              <Sparkles size={10} /> Offert
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-4xl text-gray-900 mt-1">Mon Agenda</h1>
        </div>

        <button
          type="button"
          onClick={() => openAddModal()}
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-[#f0d999] text-xs font-bold shadow-sm transition-colors cursor-pointer shrink-0"
        >
          <Plus size={15} />
          <span>Programmer une étape</span>
        </button>
      </div>

      {/* Grille principale : Calendrier esthétique + Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
        {/* COLONNE GAUCHE : Compte à rebours + Calendrier mensuel */}
        <aside className="space-y-4">
          {/* Carte Compte à rebours */}
          <div className="rounded-3xl bg-gradient-to-br from-[#1b120b] via-[#26190f] to-[#140c07] text-[#fbf6ec] border border-[#c9a45e]/35 p-5 shadow-lg space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-[0.22em] text-[#d9c08c] font-semibold">
                Cap sur le Jour J
              </span>
              {inDays !== null && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#c9a45e]/20 border border-[#c9a45e]/40 text-[#f0d999] text-[11px] font-bold">
                  {inDays === 0 ? "Aujourd'hui ✨" : inDays > 0 ? `J-${inDays}` : "Passé"}
                </span>
              )}
            </div>

            <p className="font-serif text-lg text-white leading-snug">
              {eventDayIso ? formatDayHeading(eventDayIso) : "Date à définir"}
            </p>

            {items.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#d9c08c]">
                  <span>Avancement</span>
                  <span className="font-bold text-white tabular-nums">
                    {doneCount}/{items.length} ({progressPct}%)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#b8924a] to-[#f0d999] transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Calendrier mensuel élégant */}
          <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label="Mois précédent"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-600 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="font-serif text-base text-gray-900 capitalize">{monthLabel}</span>
              <button
                type="button"
                aria-label="Mois suivant"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-600 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-gray-400">
              {WEEKDAYS.map((d, idx) => (
                <span key={idx} className="py-1">
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {calendarDays.map((cell, idx) => {
                if (!cell) return <span key={idx} />;
                const isEventDay = cell.iso === eventDayIso;
                const isSelected = cell.iso === selectedDay;
                const isToday = cell.iso === todayIso;
                const hasItems = datesWithItems.has(cell.iso);

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDay((prev) => (prev === cell.iso ? null : cell.iso))}
                    className={`relative h-9 rounded-xl text-xs font-semibold flex flex-col items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? "bg-black text-[#f0d999] shadow-xs"
                        : isEventDay
                        ? "bg-[#f5eee1] text-[#8f6f33] ring-1 ring-[#b8924a]"
                        : isToday
                        ? "bg-gray-100 text-gray-900"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <span>{cell.day}</span>
                    {hasItems && (
                      <span
                        className={`w-1 h-1 rounded-full mt-0.5 ${
                          isSelected ? "bg-[#f0d999]" : "bg-[#b8924a]"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {eventDayIso && (
              <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f5eee1] ring-1 ring-[#b8924a]" />
                  Jour J
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const d = parseIsoDate(eventDayIso);
                    if (d) setCalMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                    setSelectedDay(eventDayIso);
                  }}
                  className="font-semibold text-[#8f6f33] hover:underline cursor-pointer"
                >
                  Aller au Jour J
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* COLONNE DROITE : Filtres + Timeline éditoriale */}
        <section className="space-y-4">
          {/* Barre d'onglets simples */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-gray-100/90 border border-gray-200/70 flex-1 sm:flex-none">
              {(
                [
                  { id: "all", label: "Tout" },
                  { id: "jour-j", label: "Jour J" },
                  { id: "todo", label: "À faire" },
                ] as { id: AgendaView; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    view === tab.id ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {selectedDay && (
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black text-[#f0d999] text-xs font-semibold cursor-pointer"
              >
                <span>{formatDayHeading(selectedDay)}</span>
                <X size={13} />
              </button>
            )}

            {saving && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#8f6f33] font-medium">
                <Loader2 size={12} className="animate-spin" /> Enregistrement...
              </span>
            )}
          </div>

          {/* Timeline groupée par date */}
          {groupedByDate.length > 0 ? (
            <div className="space-y-5">
              {groupedByDate.map((group) => {
                const isDayOf = group.date === eventDayIso;
                return (
                  <div key={group.date} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2">
                        <h2 className="font-serif text-lg sm:text-xl text-gray-900">
                          {formatDayHeading(group.date)}
                        </h2>
                        {isDayOf && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#b8924a]/15 text-[#8f6f33] text-[10px] font-bold uppercase tracking-wider">
                            Jour J ✨
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddModal(group.date)}
                        className="text-xs font-semibold text-[#8f6f33] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={13} /> Ajouter
                      </button>
                    </div>

                    <div className="space-y-2.5 pl-3 border-l-2 border-[#e8dcc6] ml-2">
                      {group.items.map((it) => {
                        const tagInfo = TAG_META[it.tag] || TAG_META.preparatif;
                        return (
                          <article
                            key={it.id}
                            className={`bg-white rounded-3xl border shadow-xs p-4 transition-all ${
                              it.done
                                ? "border-gray-100 opacity-65"
                                : "border-gray-200/80 hover:border-[#b8924a]/50"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                onClick={() => handleToggleDone(it.id)}
                                aria-label={it.done ? "Marquer à faire" : "Marquer terminé"}
                                className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                  it.done
                                    ? "bg-[#b8924a] text-white"
                                    : "border-2 border-gray-300 hover:border-[#b8924a]"
                                }`}
                              >
                                {it.done && <Check size={13} strokeWidth={3} />}
                              </button>

                              <div className="flex-1 min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  {it.time && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#fbf7f0] border border-[#e6d7bd] text-[#7a5e2b] text-[11px] font-bold tabular-nums">
                                      <Clock size={11} /> {formatTimeLabel(it.time)}
                                    </span>
                                  )}
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${tagInfo.pill}`}
                                  >
                                    {tagInfo.label}
                                  </span>
                                </div>

                                <p
                                  className={`font-semibold text-sm text-gray-900 leading-snug ${
                                    it.done ? "line-through text-gray-500" : ""
                                  }`}
                                >
                                  {it.title}
                                </p>

                                {it.location && (
                                  <p className="text-xs text-gray-600 flex items-center gap-1.5">
                                    <MapPin size={12} className="text-[#b8924a] shrink-0" />
                                    <span className="truncate">{it.location}</span>
                                  </p>
                                )}

                                {it.note && <p className="text-xs text-gray-500 leading-relaxed">{it.note}</p>}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(it)}
                                  className="p-2 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                                  title="Modifier"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(it.id)}
                                  className="p-2 rounded-xl text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Supprimer"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-dashed border-[#b8924a]/40 p-9 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center mx-auto">
                <CalendarIcon size={22} />
              </div>
              <div className="space-y-1">
                <p className="font-serif text-lg text-gray-900">
                  {selectedDay
                    ? `Rien de prévu le ${formatDayHeading(selectedDay)}`
                    : items.length === 0
                    ? "Votre agenda est prêt"
                    : "Aucune étape dans cette vue"}
                </p>
                <p className="text-xs text-gray-500 max-w-sm mx-auto">
                  Programmez vos rendez-vous préparatifs et le déroulé heure par heure de votre événement.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openAddModal(selectedDay || undefined)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-black text-[#f0d999] text-xs font-bold cursor-pointer"
                >
                  <Plus size={14} /> Programmer une étape
                </button>
                {items.length === 0 && !selectedDay && (
                  <button
                    type="button"
                    onClick={handleSeedDayOfProgram}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#b8924a]/40 bg-[#fbf7f0] hover:bg-[#f5eee1] text-[#8f6f33] text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles size={13} /> Exemple programme Jour J
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Modale d'ajout / édition d'étape */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden border border-gray-100">
            <div className="px-5 pt-5 pb-3 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-serif text-xl text-gray-900">
                {editingId ? "Modifier l'étape" : "Programmer une étape"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSaveForm}
              className="p-5 space-y-3.5 text-xs pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            >
              <div>
                <label className="block font-bold text-gray-700 mb-1.5">Titre *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex : Essayage tenue, Arrivée traiteur, Cérémonie..."
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1.5">Type</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["jour-j", "rdv", "preparatif"] as AgendaTag[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setForm({ ...form, tag: t })}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        form.tag === t
                          ? "bg-black text-[#f0d999] border-black"
                          : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      {TAG_META[t].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-gray-700">Date *</label>
                    {eventDayIso && form.date !== eventDayIso && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, date: eventDayIso, tag: "jour-j" })}
                        className="text-[10px] font-bold text-[#8f6f33] hover:underline cursor-pointer"
                      >
                        Jour J
                      </button>
                    )}
                  </div>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1.5">Heure (optionnel)</label>
                  <input
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1.5">Lieu (optionnel)</label>
                <input
                  type="text"
                  placeholder="Ex : Hôtel Radisson, Maison familiale..."
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1.5">Note (optionnel)</label>
                <textarea
                  rows={2}
                  placeholder="Contact sur place, détail à ne pas oublier..."
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35 resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={!form.title.trim() || !form.date}
                  className="flex-1 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-[#f0d999] font-bold disabled:opacity-40 cursor-pointer"
                >
                  {editingId ? "Enregistrer" : "Ajouter"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
