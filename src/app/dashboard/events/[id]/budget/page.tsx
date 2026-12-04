"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Camera,
  Car,
  Check,
  Flower2,
  Loader2,
  Mail,
  Music,
  Pencil,
  Plus,
  Shirt,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEvents } from "@/store/EventsContext";
import {
  defalquerChargeAction,
  deleteBudgetExpenseAction,
  getEventBudgetAndExpensesAction,
  saveBudgetExpenseAction,
  updateEventBudgetAction,
} from "@/app/actions/budgetActions";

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
  velvet: "radial-gradient(120% 90% at 100% 0%, rgba(201,164,94,0.22) 0%, transparent 55%), linear-gradient(150deg, #2a1c10 0%, #1a110a 55%, #120b06 100%)",
  paid: "#3f7a52",
  due: "#b7791f",
  over: "#c0392b",
};

interface ExpenseItem {
  id: string;
  description: string;
  category: string;
  date: string;
  amount: number;
  status: "Payé" | "En attente" | "À engager";
}

interface EventBudgetInfo {
  id: string;
  name: string;
  budgetTotal: number;
  date?: string;
}

const POSTES: { key: string; icon: LucideIcon }[] = [
  { key: "Salle", icon: Building2 },
  { key: "Traiteur", icon: UtensilsCrossed },
  { key: "Tenues", icon: Shirt },
  { key: "Décoration", icon: Flower2 },
  { key: "Photo & vidéo", icon: Camera },
  { key: "Musique", icon: Music },
  { key: "Beauté", icon: Sparkles },
  { key: "Transport", icon: Car },
  { key: "Invitations", icon: Mail },
  { key: "Autre", icon: Wallet },
];

const posteOf = (category?: string) => POSTES.find((p) => p.key === category) ?? POSTES[POSTES.length - 1];

const groupDigits = (n: number | string) =>
  String(n).replace(/\D/g, "").replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, " ");

const fcfa = (amount: number) => `${amount < 0 ? "− " : ""}${groupDigits(Math.round(Math.abs(amount))) || "0"} F`;

const isPaid = (status: string) => status === "Payé";

const todayIso = () => new Date().toISOString().split("T")[0];

function formatShortDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Anneau de progression : payé (or) puis à payer (or clair) sur le budget. */
function BudgetRing({ paid, due, total, size = 148 }: { paid: number; due: number; total: number; size?: number }) {
  const stroke = 11;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const paidPct = total > 0 ? Math.min(1, paid / total) : 0;
  const duePct = total > 0 ? Math.min(1 - paidPct, due / total) : 0;
  const over = total > 0 && paid + due > total;
  const usedPct = total > 0 ? Math.round(((paid + due) / total) * 100) : 0;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(240,217,153,0.35)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(paidPct + duePct) * circ} ${circ}`}
          style={{ transition: "stroke-dasharray 600ms ease" }}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? "#e2735f" : "url(#ring-gold)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${paidPct * circ} ${circ}`}
          style={{ transition: "stroke-dasharray 600ms ease" }}
        />
        <defs>
          <linearGradient id="ring-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c9a04e" />
            <stop offset="100%" stopColor="#f3dfaa" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-serif leading-none" style={{ fontSize: size * 0.24, color: over ? "#f2a493" : "#fbf6ec", fontVariantNumeric: "lining-nums" }}>
          {usedPct}%
        </span>
        <span style={{ marginTop: 4, fontSize: 10, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(240,217,153,0.75)" }}>
          engagé
        </span>
      </div>
    </div>
  );
}

export default function BudgetPlannerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { events, refreshEvents } = useEvents();

  const [event, setEvent] = useState<EventBudgetInfo | null>(null);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Budget global
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

  // Feuille d'ajout / modification
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ description: "", category: "Salle", amount: "", date: todayIso(), paid: false });

  const loadData = async () => {
    try {
      setErrorMsg(null);
      const res = await getEventBudgetAndExpensesAction(id);
      if (res.success && res.event) {
        setEvent({ id: res.event.id, name: res.event.name, budgetTotal: res.event.budgetTotal || 0, date: res.event.date });
        setExpenses(res.expenses || []);
      } else {
        const match = events.find((e) => e.id === id);
        if (match) setEvent({ id: match.id, name: match.name, budgetTotal: match.budget?.total || 0, date: match.date });
        else setErrorMsg("Événement introuvable.");
      }
    } catch {
      setErrorMsg("Impossible de charger votre budget.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const budget = event?.budgetTotal || 0;

  const totals = useMemo(() => {
    let paid = 0;
    let due = 0;
    const byPoste = new Map<string, number>();
    expenses.forEach((e) => {
      const amt = Number(e.amount) || 0;
      if (isPaid(e.status)) paid += amt;
      else due += amt;
      const k = posteOf(e.category).key;
      byPoste.set(k, (byPoste.get(k) || 0) + amt);
    });
    const left = budget - paid - due;
    const breakdown = [...byPoste.entries()].sort((a, b) => b[1] - a[1]);
    return { paid, due, left, breakdown, total: paid + due };
  }, [expenses, budget]);

  const toPay = useMemo(
    () => expenses.filter((e) => !isPaid(e.status)).sort((a, b) => (a.date || "").localeCompare(b.date || "")),
    [expenses]
  );
  const paidList = useMemo(
    () => expenses.filter((e) => isPaid(e.status)).sort((a, b) => (b.date || "").localeCompare(a.date || "")),
    [expenses]
  );

  /* ---------- Budget ---------- */
  const startEditBudget = () => {
    setBudgetInput(budget > 0 ? groupDigits(budget) : "");
    setIsEditingBudget(true);
  };

  const saveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(budgetInput.replace(/\D/g, ""));
    if (!value || value < 0) return;
    setSavingBudget(true);
    setEvent((prev) => (prev ? { ...prev, budgetTotal: value } : prev));
    const res = await updateEventBudgetAction(id, value);
    setSavingBudget(false);
    if (res.success) {
      setIsEditingBudget(false);
      refreshEvents?.();
    } else {
      alert("Le budget n'a pas pu être enregistré.");
      await loadData();
    }
  };

  /* ---------- Dépenses ---------- */
  const openAdd = (category = "Salle") => {
    setEditingId(null);
    setForm({ description: category === "Autre" ? "" : category, category, amount: "", date: todayIso(), paid: false });
    setSheetOpen(true);
  };

  const openEdit = (exp: ExpenseItem) => {
    setEditingId(exp.id);
    setForm({
      description: exp.description,
      category: posteOf(exp.category).key,
      amount: groupDigits(exp.amount),
      date: exp.date || todayIso(),
      paid: isPaid(exp.status),
    });
    setSheetOpen(true);
  };

  const saveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount.replace(/\D/g, ""));
    const description = form.description.trim() || form.category;
    if (!amount) return;
    setSaving(true);
    const res = await saveBudgetExpenseAction({
      id: editingId || undefined,
      eventId: id,
      description,
      category: form.category,
      date: form.date || todayIso(),
      amount,
      status: form.paid ? "Payé" : "À engager",
    });
    setSaving(false);
    if (res.success) {
      setSheetOpen(false);
      await loadData();
      refreshEvents?.();
    } else {
      alert("La dépense n'a pas pu être enregistrée : " + (res.error || "erreur inconnue"));
    }
  };

  const togglePaid = async (exp: ExpenseItem) => {
    const nowPaid = !isPaid(exp.status);
    setExpenses((prev) => prev.map((x) => (x.id === exp.id ? { ...x, status: nowPaid ? "Payé" : "À engager" } : x)));
    const res = nowPaid
      ? await defalquerChargeAction({ expenseId: exp.id, eventId: id, montantReel: exp.amount, dateReglement: todayIso() })
      : await saveBudgetExpenseAction({
          id: exp.id,
          eventId: id,
          description: exp.description,
          category: exp.category || "Autre",
          date: exp.date || todayIso(),
          amount: exp.amount,
          status: "À engager",
        });
    if (!res.success) await loadData();
    else refreshEvents?.();
  };

  const removeExpense = async () => {
    if (!editingId || !confirm("Supprimer cette dépense ?")) return;
    const target = editingId;
    setSheetOpen(false);
    setExpenses((prev) => prev.filter((x) => x.id !== target));
    await deleteBudgetExpenseAction(target, id);
    refreshEvents?.();
  };

  if (loading) {
    return (
      <div className="flex h-[60vh] w-full flex-col items-center justify-center gap-3">
        <Loader2 size={26} className="animate-spin" style={{ color: C.gold }} />
        <p style={{ fontSize: 13, color: C.muted }}>Chargement de votre budget…</p>
      </div>
    );
  }

  if (!event || errorMsg) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <Wallet size={32} className="mx-auto" style={{ color: C.gold }} />
        <h2 className="font-serif text-2xl" style={{ color: C.ink }}>Événement introuvable</h2>
        <Link href="/dashboard" className="inline-flex px-5 py-2.5 rounded-full text-xs font-bold" style={{ background: C.ink, color: C.goldLight }}>
          Retour à mes invitations
        </Link>
      </div>
    );
  }

  const over = budget > 0 && totals.left < 0;

  return (
    <div className="max-w-4xl mx-auto w-full pb-16 animate-in fade-in duration-300">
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
            Mon <span className="font-script" style={{ color: C.gold, fontSize: "1.15em" }}>budget</span>
          </h1>
        </div>
        <button
          type="button"
          onClick={() => openAdd()}
          className="hidden sm:inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-transform active:scale-95 cursor-pointer"
          style={{ background: C.ink, color: C.goldLight, boxShadow: "0 10px 24px -14px rgba(29,18,10,0.8)" }}
        >
          <Plus size={16} /> Ajouter une dépense
        </button>
      </header>

      {/* Carte budget */}
      <section
        className="relative overflow-hidden mt-5"
        style={{ background: C.velvet, borderRadius: 28, border: "1px solid rgba(201,164,94,0.35)", boxShadow: "0 30px 60px -36px rgba(18,11,6,0.9)" }}
      >
        <div aria-hidden className="absolute inset-3 pointer-events-none" style={{ border: "1px solid rgba(201,164,94,0.16)", borderRadius: 20 }} />

        {budget === 0 || isEditingBudget ? (
          <form onSubmit={saveBudget} className="relative px-6 py-9 sm:py-11 text-center">
            <p style={{ fontSize: 11, letterSpacing: "0.28em", textTransform: "uppercase", color: "rgba(240,217,153,0.85)" }}>
              {budget === 0 ? "Pour commencer" : "Votre budget"}
            </p>
            <h2 className="font-serif mt-2" style={{ fontSize: "clamp(1.6rem, 4vw, 2.1rem)", color: "#fbf6ec", lineHeight: 1.15 }}>
              Combien souhaitez-vous dépenser&nbsp;?
            </h2>
            <div className="mx-auto mt-6 flex items-center justify-center gap-2" style={{ maxWidth: 340 }}>
              <div
                className="flex-1 flex items-baseline justify-center gap-2 px-4 py-3"
                style={{ borderBottom: "1px solid rgba(240,217,153,0.5)" }}
              >
                <input
                  autoFocus
                  inputMode="numeric"
                  placeholder="2 500 000"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(groupDigits(e.target.value))}
                  className="w-full bg-transparent text-center font-serif outline-none"
                  style={{ fontSize: "2.2rem", color: "#fbf6ec", fontVariantNumeric: "lining-nums" }}
                  aria-label="Budget total en francs CFA"
                />
                <span style={{ color: C.goldLight, fontSize: 15 }}>F</span>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-center gap-2">
              {budget > 0 && (
                <button
                  type="button"
                  onClick={() => setIsEditingBudget(false)}
                  className="rounded-full px-5 py-2.5 text-sm cursor-pointer"
                  style={{ color: "rgba(251,246,236,0.75)", border: "1px solid rgba(255,255,255,0.18)" }}
                >
                  Annuler
                </button>
              )}
              <button
                type="submit"
                disabled={savingBudget || !budgetInput}
                className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-40"
                style={{ background: "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 50%, #d4af57 100%)", color: C.ink }}
              >
                {savingBudget ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                Valider
              </button>
            </div>
          </form>
        ) : (
          <div className="relative px-6 py-7 sm:px-9 sm:py-8 flex flex-col sm:flex-row items-center gap-6 sm:gap-9">
            <BudgetRing paid={totals.paid} due={totals.due} total={budget} />

            <div className="flex-1 w-full min-w-0">
              <div className="text-center sm:text-left">
                <p style={{ fontSize: 11, letterSpacing: "0.28em", textTransform: "uppercase", color: "rgba(240,217,153,0.85)" }}>
                  {over ? "Dépassement" : "Il vous reste"}
                </p>
                <p className="font-serif mt-1" style={{ fontSize: "clamp(2.3rem, 6vw, 3rem)", lineHeight: 1, color: over ? "#f2a493" : "#fbf6ec", fontVariantNumeric: "lining-nums" }}>
                  {fcfa(Math.abs(totals.left))}
                </p>
                <button
                  type="button"
                  onClick={startEditBudget}
                  className="mt-2 inline-flex items-center gap-1.5 cursor-pointer hover:underline"
                  style={{ fontSize: 13, color: "rgba(251,246,236,0.7)" }}
                >
                  sur un budget de {fcfa(budget)} <Pencil size={12} style={{ color: C.goldLight }} />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                {[
                  { label: "Payé", value: totals.paid, dot: "linear-gradient(115deg,#c9a04e,#f3dfaa)" },
                  { label: "À payer", value: totals.due, dot: "rgba(240,217,153,0.4)" },
                ].map((s) => (
                  <div key={s.label} className="px-4 py-3" style={{ borderRadius: 16, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
                    <span className="flex items-center gap-2" style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: "rgba(251,246,236,0.6)" }}>
                      <span style={{ width: 8, height: 8, borderRadius: 99, background: s.dot }} />
                      {s.label}
                    </span>
                    <p className="font-serif mt-1" style={{ fontSize: "1.35rem", color: "#fbf6ec", fontVariantNumeric: "lining-nums" }}>
                      {fcfa(s.value)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Ajout rapide par poste */}
      <section className="mt-8">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-serif" style={{ fontSize: "1.45rem", color: C.ink }}>Ajouter une dépense</h2>
          <span style={{ fontSize: 12, color: C.muted }}>Touchez un poste</span>
        </div>
        <div className="mt-3 grid grid-cols-5 gap-2 sm:gap-3">
          {POSTES.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => openAdd(p.key)}
              className="group flex flex-col items-center gap-1.5 py-3 px-1 transition-all hover:-translate-y-0.5 active:scale-95 cursor-pointer"
              style={{ borderRadius: 18, background: "#fff", border: `1px solid ${C.line}` }}
            >
              <span
                className="flex items-center justify-center transition-colors"
                style={{ width: 40, height: 40, borderRadius: 99, background: C.ivory, border: "1px solid rgba(184,146,74,0.35)", color: C.goldDeep }}
              >
                <p.icon size={18} strokeWidth={1.6} />
              </span>
              <span className="text-center leading-tight" style={{ fontSize: 11.5, color: C.brown, fontWeight: 500 }}>
                {p.key}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Listes */}
      {expenses.length === 0 ? (
        <div className="mt-8 text-center px-6 py-10" style={{ borderRadius: 24, border: `1px dashed rgba(184,146,74,0.45)`, background: "rgba(255,255,255,0.6)" }}>
          <p className="font-serif" style={{ fontSize: "1.3rem", color: C.ink }}>Aucune dépense pour l&apos;instant</p>
          <p className="mx-auto mt-1.5" style={{ fontSize: 13.5, color: C.muted, maxWidth: 340 }}>
            Notez chaque dépense, payée ou à venir. Le reste se calcule tout seul.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_280px] items-start">
          <div className="space-y-8 min-w-0">
            {toPay.length > 0 && (
              <ExpenseGroup title="À payer" total={totals.due} items={toPay} onToggle={togglePaid} onEdit={openEdit} />
            )}
            {paidList.length > 0 && (
              <ExpenseGroup title="Déjà payé" total={totals.paid} items={paidList} onToggle={togglePaid} onEdit={openEdit} />
            )}
          </div>

          {totals.breakdown.length > 0 && (
            <aside className="p-5" style={{ borderRadius: 24, background: "#fff", border: `1px solid ${C.line}` }}>
              <h3 className="font-serif" style={{ fontSize: "1.2rem", color: C.ink }}>Par poste</h3>
              <ul className="mt-4 space-y-3.5">
                {totals.breakdown.map(([key, amount]) => {
                  const P = posteOf(key);
                  const pct = totals.total > 0 ? Math.round((amount / totals.total) * 100) : 0;
                  return (
                    <li key={key}>
                      <div className="flex items-center justify-between gap-2" style={{ fontSize: 13 }}>
                        <span className="flex items-center gap-2 min-w-0" style={{ color: C.brown }}>
                          <P.icon size={14} strokeWidth={1.7} style={{ color: C.gold }} />
                          <span className="truncate">{key}</span>
                        </span>
                        <span style={{ color: C.ink, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{fcfa(amount)}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden" style={{ borderRadius: 99, background: "#f3ece0" }}>
                        <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: "linear-gradient(90deg,#c9a04e,#e8cf8f)", transition: "width 500ms ease" }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </aside>
          )}
        </div>
      )}

      {/* Bouton flottant mobile */}
      <button
        type="button"
        onClick={() => openAdd()}
        aria-label="Ajouter une dépense"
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
            if (e.target === e.currentTarget && !saving) setSheetOpen(false);
          }}
        >
          <form
            onSubmit={saveExpense}
            className="w-full sm:max-w-md overflow-hidden sm:!rounded-[28px] animate-in slide-in-from-bottom-6 duration-200"
            style={{ background: C.ivory, borderRadius: "28px 28px 0 0", boxShadow: "0 -20px 60px -20px rgba(18,11,6,0.5)" }}
          >
            <div className="sm:hidden mx-auto mt-2.5" style={{ width: 40, height: 4, borderRadius: 99, background: "#dccbb0" }} />
            <div className="flex items-center justify-between px-6 pt-4">
              <h2 className="font-serif" style={{ fontSize: "1.45rem", color: C.ink }}>
                {editingId ? "Modifier la dépense" : "Nouvelle dépense"}
              </h2>
              <button type="button" onClick={() => setSheetOpen(false)} aria-label="Fermer" className="p-2 -mr-2 rounded-full cursor-pointer" style={{ color: C.muted }}>
                <X size={20} />
              </button>
            </div>

            <div className="px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5">
              {/* Montant */}
              <div className="text-center">
                <div className="flex items-baseline justify-center gap-2" style={{ borderBottom: `1px solid ${C.line}`, paddingBottom: 6 }}>
                  <input
                    autoFocus
                    required
                    inputMode="numeric"
                    placeholder="0"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: groupDigits(e.target.value) })}
                    className="w-full bg-transparent text-center font-serif outline-none"
                    style={{ fontSize: "2.6rem", color: C.ink, fontVariantNumeric: "lining-nums" }}
                    aria-label="Montant en francs CFA"
                  />
                  <span style={{ fontSize: 16, color: C.goldDeep }}>F</span>
                </div>
              </div>

              {/* Poste */}
              <div>
                <p style={{ fontSize: 12, fontWeight: 600, color: C.brown, marginBottom: 8 }}>Poste</p>
                <div className="flex flex-wrap gap-1.5">
                  {POSTES.map((p) => {
                    const active = form.category === p.key;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            category: p.key,
                            description: !f.description || POSTES.some((x) => x.key === f.description) ? (p.key === "Autre" ? "" : p.key) : f.description,
                          }))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 transition-colors cursor-pointer"
                        style={{
                          borderRadius: 99,
                          fontSize: 13,
                          background: active ? C.ink : "#fff",
                          color: active ? C.goldLight : C.brown,
                          border: `1px solid ${active ? C.ink : C.line}`,
                        }}
                      >
                        <p.icon size={13} strokeWidth={1.8} />
                        {p.key}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Libellé */}
              <label className="block">
                <span style={{ fontSize: 12, fontWeight: 600, color: C.brown }}>Libellé</span>
                <input
                  placeholder="Ex : Acompte traiteur"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1.5 w-full px-4 py-3 outline-none focus:ring-2"
                  style={{ borderRadius: 14, background: "#fff", border: `1px solid ${C.line}`, fontSize: 16, color: C.ink }}
                />
              </label>

              {/* Statut + date */}
              <div className="grid grid-cols-2 gap-2 p-1" style={{ borderRadius: 16, background: "#f1e8d8" }}>
                {[
                  { v: false, label: "À payer" },
                  { v: true, label: "Déjà payé" },
                ].map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    onClick={() => setForm({ ...form, paid: o.v })}
                    className="py-2.5 text-sm font-semibold transition-all cursor-pointer"
                    style={{
                      borderRadius: 12,
                      background: form.paid === o.v ? "#fff" : "transparent",
                      color: form.paid === o.v ? C.ink : C.muted,
                      boxShadow: form.paid === o.v ? "0 2px 8px -4px rgba(29,18,10,0.3)" : "none",
                    }}
                  >
                    {o.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between gap-3">
                <span style={{ fontSize: 12, fontWeight: 600, color: C.brown }}>{form.paid ? "Payé le" : "À régler le"}</span>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="px-3 py-2 outline-none"
                  style={{ borderRadius: 12, background: "#fff", border: `1px solid ${C.line}`, fontSize: 15, color: C.ink }}
                />
              </label>

              <div className="flex items-center gap-2 pt-1">
                {editingId && (
                  <button
                    type="button"
                    onClick={removeExpense}
                    aria-label="Supprimer la dépense"
                    className="flex items-center justify-center cursor-pointer"
                    style={{ width: 50, height: 50, borderRadius: 16, border: "1px solid #f0d4cf", color: C.over, background: "#fff" }}
                  >
                    <Trash2 size={18} />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving || !form.amount}
                  className="flex-1 inline-flex items-center justify-center gap-2 font-semibold disabled:opacity-40 cursor-pointer active:scale-[0.98]"
                  style={{ height: 50, borderRadius: 16, background: C.ink, color: C.goldLight, fontSize: 15 }}
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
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

function ExpenseGroup({
  title,
  total,
  items,
  onToggle,
  onEdit,
}: {
  title: string;
  total: number;
  items: ExpenseItem[];
  onToggle: (e: ExpenseItem) => void;
  onEdit: (e: ExpenseItem) => void;
}) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="font-serif" style={{ fontSize: "1.45rem", color: C.ink }}>
          {title} <span style={{ fontSize: 14, color: C.muted, fontFamily: "inherit" }}>· {items.length}</span>
        </h2>
        <span style={{ fontSize: 14, fontWeight: 600, color: C.goldDeep, fontVariantNumeric: "tabular-nums" }}>{fcfa(total)}</span>
      </div>
      <ul className="mt-3 overflow-hidden" style={{ borderRadius: 22, background: "#fff", border: `1px solid ${C.line}` }}>
        {items.map((exp, i) => {
          const P = posteOf(exp.category);
          const paid = isPaid(exp.status);
          return (
            <li key={exp.id} className="flex items-center gap-3 px-4 py-3.5" style={{ borderTop: i ? `1px solid ${C.line}` : "none" }}>
              <button type="button" onClick={() => onEdit(exp)} className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer">
                <span
                  className="flex items-center justify-center shrink-0"
                  style={{ width: 40, height: 40, borderRadius: 99, background: C.ivory, border: "1px solid rgba(184,146,74,0.3)", color: C.goldDeep }}
                >
                  <P.icon size={17} strokeWidth={1.6} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate" style={{ fontSize: 15, fontWeight: 600, color: paid ? C.brown : C.ink }}>
                    {exp.description}
                  </span>
                  <span className="block truncate" style={{ fontSize: 12.5, color: C.muted }}>
                    {exp.description === P.key ? "" : P.key}
                    {exp.date ? `${exp.description === P.key ? "" : " · "}${formatShortDate(exp.date)}` : ""}
                  </span>
                </span>
                <span className="shrink-0 font-serif" style={{ fontSize: "1.15rem", color: paid ? C.brown : C.ink, fontVariantNumeric: "lining-nums" }}>
                  {fcfa(exp.amount)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onToggle(exp)}
                aria-label={paid ? "Remettre à payer" : "Marquer comme payé"}
                title={paid ? "Remettre à payer" : "Marquer comme payé"}
                className="shrink-0 flex items-center justify-center transition-all active:scale-90 cursor-pointer"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 99,
                  background: paid ? "linear-gradient(115deg,#c9a04e,#e8cf8f)" : "#fff",
                  border: paid ? "none" : "1.5px solid #d9c9ad",
                  color: paid ? C.ink : "#cdbb9a",
                }}
              >
                <Check size={16} strokeWidth={2.6} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
