"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useEvents } from "@/store/EventsContext";
import {
  defalquerChargeAction,
  deleteBudgetExpenseAction,
  getEventBudgetAndExpensesAction,
  saveBudgetExpenseAction,
  updateEventBudgetAction,
} from "@/app/actions/budgetActions";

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

type ChargeFilter = "Toutes" | "Payées" | "Prévues";

const formatFcfa = (amount: number) =>
  `${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;

const isPaid = (status: string) => status === "Payé";

export default function BudgetPlannerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { events, refreshEvents } = useEvents();

  const [event, setEvent] = useState<EventBudgetInfo | null>(null);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Édition du budget initial
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

  // Filtre & recherche
  const [filter, setFilter] = useState<ChargeFilter>("Toutes");
  const [search, setSearch] = useState("");

  // Modale ajout / édition d'une charge libre
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingCharge, setSavingCharge] = useState(false);
  const [form, setForm] = useState({
    description: "",
    amount: "",
    date: new Date().toISOString().split("T")[0],
    status: "Payé" as "Payé" | "À engager",
  });

  const loadData = async () => {
    try {
      setErrorMsg(null);
      const res = await getEventBudgetAndExpensesAction(id);
      if (res.success && res.event) {
        setEvent({
          id: res.event.id,
          name: res.event.name,
          budgetTotal: res.event.budgetTotal || 0,
          date: res.event.date,
        });
        setExpenses(res.expenses || []);
      } else {
        const match = events.find((e) => e.id === id);
        if (match) {
          setEvent({
            id: match.id,
            name: match.name,
            budgetTotal: match.budget?.total || 0,
            date: match.date,
          });
        } else {
          setErrorMsg("Événement introuvable.");
        }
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

  // Calculs automatiques en temps réel
  const budgetInitial = event?.budgetTotal || 0;

  const totals = useMemo(() => {
    let paidSum = 0;
    let plannedSum = 0;
    let paidCount = 0;
    let plannedCount = 0;

    expenses.forEach((exp) => {
      const amt = Number(exp.amount) || 0;
      if (isPaid(exp.status)) {
        paidSum += amt;
        paidCount++;
      } else {
        plannedSum += amt;
        plannedCount++;
      }
    });

    const remaining = budgetInitial - paidSum;
    const projectedRemaining = budgetInitial - paidSum - plannedSum;
    const percentUsed = budgetInitial > 0 ? Math.min(100, Math.round((paidSum / budgetInitial) * 100)) : 0;
    const isOverBudget = budgetInitial > 0 && remaining < 0;

    return {
      paidSum,
      plannedSum,
      paidCount,
      plannedCount,
      remaining,
      projectedRemaining,
      percentUsed,
      isOverBudget,
    };
  }, [expenses, budgetInitial]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      if (filter === "Payées" && !isPaid(exp.status)) return false;
      if (filter === "Prévues" && isPaid(exp.status)) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        if (!exp.description.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [expenses, filter, search]);

  /* ---------- Actions Budget initial ---------- */
  const startEditBudget = () => {
    setBudgetInput(budgetInitial > 0 ? String(budgetInitial) : "");
    setIsEditingBudget(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = Number(budgetInput.replace(/\s+/g, ""));
    if (Number.isNaN(cleaned) || cleaned < 0) return;
    setSavingBudget(true);
    setEvent((prev) => (prev ? { ...prev, budgetTotal: cleaned } : null));
    const res = await updateEventBudgetAction(id, cleaned);
    setSavingBudget(false);
    if (res.success) {
      setIsEditingBudget(false);
      refreshEvents?.();
    } else {
      alert("Erreur lors de la mise à jour du budget.");
      await loadData();
    }
  };

  /* ---------- Actions Charges ---------- */
  const openAddModal = (defaultStatus: "Payé" | "À engager" = "Payé") => {
    setEditingId(null);
    setForm({
      description: "",
      amount: "",
      date: new Date().toISOString().split("T")[0],
      status: defaultStatus,
    });
    setModalOpen(true);
  };

  const openEditModal = (exp: ExpenseItem) => {
    setEditingId(exp.id);
    setForm({
      description: exp.description,
      amount: String(exp.amount),
      date: exp.date || new Date().toISOString().split("T")[0],
      status: isPaid(exp.status) ? "Payé" : "À engager",
    });
    setModalOpen(true);
  };

  const handleSaveCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(form.amount.replace(/\s+/g, ""));
    if (!form.description.trim() || Number.isNaN(amountNum) || amountNum < 0) return;

    setSavingCharge(true);
    const res = await saveBudgetExpenseAction({
      id: editingId || undefined,
      eventId: id,
      description: form.description.trim(),
      category: "Charge libre",
      date: form.date || new Date().toISOString().split("T")[0],
      amount: amountNum,
      status: form.status,
    });

    if (res.success) {
      setModalOpen(false);
      await loadData();
      refreshEvents?.();
    } else {
      alert("Impossible d'enregistrer cette charge : " + (res.error || "Erreur inconnue"));
    }
    setSavingCharge(false);
  };

  const handleTogglePaid = async (exp: ExpenseItem) => {
    const nextStatus: "Payé" | "À engager" = isPaid(exp.status) ? "À engager" : "Payé";
    // Mise à jour optimiste instantanée : déduit ou recrédite le budget en direct
    setExpenses((prev) => prev.map((item) => (item.id === exp.id ? { ...item, status: nextStatus } : item)));

    const res =
      nextStatus === "Payé"
        ? await defalquerChargeAction({
            expenseId: exp.id,
            eventId: id,
            montantReel: exp.amount,
            dateReglement: exp.date || new Date().toISOString().split("T")[0],
          })
        : await saveBudgetExpenseAction({
            id: exp.id,
            eventId: id,
            description: exp.description,
            category: exp.category || "Charge libre",
            date: exp.date || new Date().toISOString().split("T")[0],
            amount: exp.amount,
            status: "À engager",
          });

    if (!res.success) {
      await loadData();
    } else {
      refreshEvents?.();
    }
  };

  const handleDeleteCharge = async (expenseId: string) => {
    if (!confirm("Supprimer cette charge ?")) return;
    setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
    await deleteBudgetExpenseAction(expenseId, id);
    refreshEvents?.();
  };

  if (loading) {
    return (
      <div className="flex h-[60vh] w-full flex-col items-center justify-center gap-3 text-[#8f6f33]">
        <div className="w-9 h-9 border-2 border-[#b8924a] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-medium text-gray-500">Chargement de votre Budget Planner...</p>
      </div>
    );
  }

  if (!event || errorMsg) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <Wallet size={32} className="mx-auto text-[#b8924a]" />
        <h2 className="font-serif text-2xl text-gray-900">Événement introuvable</h2>
        <Link href="/dashboard" className="inline-flex px-5 py-2.5 rounded-full bg-black text-[#f0d999] text-xs font-bold">
          Retour à mes invitations
        </Link>
      </div>
    );
  }

  const parsedModalAmount = Number(form.amount.replace(/\s+/g, ""));

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5 pb-12 animate-in fade-in duration-200">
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
          <h1 className="font-serif text-2xl sm:text-4xl text-gray-900 mt-1">Budget Planner</h1>
        </div>

        <button
          type="button"
          onClick={() => openAddModal("Payé")}
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-[#f0d999] text-xs font-bold shadow-sm transition-colors cursor-pointer shrink-0"
        >
          <Plus size={15} />
          <span>Ajouter une charge</span>
        </button>
      </div>

      {/* Carte principale Budget (Noir & Or) */}
      <section className="rounded-3xl bg-gradient-to-br from-[#1b120b] via-[#26190f] to-[#140c07] text-[#fbf6ec] border border-[#c9a45e]/35 shadow-xl p-5 sm:p-7 space-y-5 relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-56 h-56 rounded-full bg-[#c9a45e]/12 blur-2xl pointer-events-none" />

        {/* Ligne Budget initial + édition inline */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <span className="text-[10px] uppercase tracking-[0.22em] text-[#d9c08c] font-semibold">
              Budget initial de l&apos;événement
            </span>
            {!isEditingBudget ? (
              <div className="flex items-center gap-2.5 mt-1">
                <p className="font-serif text-2xl sm:text-3xl text-white tabular-nums">
                  {budgetInitial > 0 ? formatFcfa(budgetInitial) : "Non défini"}
                </p>
                <button
                  type="button"
                  onClick={startEditBudget}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[#f0d999] text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  <Pencil size={11} />
                  <span>{budgetInitial > 0 ? "Modifier" : "Définir"}</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveBudget} className="flex flex-wrap items-center gap-2 mt-2">
                <input
                  type="number"
                  min="0"
                  step="1000"
                  autoFocus
                  placeholder="Ex : 2500000"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-44 sm:w-52 px-3.5 py-2 rounded-xl bg-white/10 border border-[#c9a45e]/50 text-white placeholder-white/40 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#c9a45e]"
                />
                <button
                  type="submit"
                  disabled={savingBudget}
                  className="px-3.5 py-2 rounded-xl bg-[#c9a45e] hover:bg-[#d8b46d] text-[#1a0f07] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {savingBudget ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  <span>Valider</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingBudget(false)}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white/80 text-xs font-semibold cursor-pointer"
                >
                  Annuler
                </button>
              </form>
            )}
          </div>

          {budgetInitial > 0 && (
            <div className="sm:text-right">
              <span className="text-[10px] uppercase tracking-[0.2em] text-white/60 block">Utilisé</span>
              <span className="font-sans text-xl sm:text-2xl font-extrabold text-[#f0d999] tabular-nums">
                {totals.percentUsed}%
              </span>
            </div>
          )}
        </div>

        {/* 2 gros indicateurs : Dépensé & Restant */}
        <div className="relative z-10 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/6 border border-white/10 p-3.5 sm:p-4">
            <span className="text-[10px] uppercase tracking-wider text-white/65 font-semibold block">
              Dépensé ({totals.paidCount})
            </span>
            <p className="font-sans text-lg sm:text-2xl font-extrabold text-white tabular-nums mt-1">
              {formatFcfa(totals.paidSum)}
            </p>
          </div>

          <div
            className={`rounded-2xl border p-3.5 sm:p-4 ${
              totals.isOverBudget
                ? "bg-rose-500/15 border-rose-400/40"
                : "bg-emerald-500/12 border-emerald-400/30"
            }`}
          >
            <span
              className={`text-[10px] uppercase tracking-wider font-semibold block ${
                totals.isOverBudget ? "text-rose-200" : "text-emerald-200"
              }`}
            >
              {totals.isOverBudget ? "Dépassement" : "Budget restant"}
            </span>
            <p
              className={`font-sans text-lg sm:text-2xl font-extrabold tabular-nums mt-1 ${
                totals.isOverBudget ? "text-rose-300" : "text-emerald-300"
              }`}
            >
              {budgetInitial > 0 ? formatFcfa(totals.remaining) : "—"}
            </p>
          </div>
        </div>

        {/* Barre de progression + résumé des charges prévues */}
        {budgetInitial > 0 && (
          <div className="relative z-10 space-y-2">
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  totals.isOverBudget
                    ? "bg-rose-400"
                    : totals.percentUsed >= 85
                    ? "bg-amber-400"
                    : "bg-gradient-to-r from-[#b8924a] to-[#f0d999]"
                }`}
                style={{ width: `${Math.min(100, totals.percentUsed)}%` }}
              />
            </div>

            {totals.plannedSum > 0 && (
              <p className="text-[11px] text-[#d9c08c]/90 flex flex-wrap items-center justify-between gap-1">
                <span>
                  ⏳ {formatFcfa(totals.plannedSum)} prévu{totals.plannedCount > 1 ? "s" : ""} (non encore payé
                  {totals.plannedCount > 1 ? "s" : ""})
                </span>
                <span>Reste estimé après règlement : {formatFcfa(totals.projectedRemaining)}</span>
              </p>
            )}

            {totals.isOverBudget && (
              <p className="text-xs text-rose-200 flex items-center gap-1.5 pt-0.5">
                <AlertTriangle size={14} className="shrink-0" />
                <span>Vos dépenses payées dépassent votre budget initial de {formatFcfa(Math.abs(totals.remaining))}.</span>
              </p>
            )}
          </div>
        )}
      </section>

      {/* Filtres & Recherche des charges */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-gray-100/90 border border-gray-200/70 sm:w-auto">
            {(
              [
                { key: "Toutes", count: expenses.length },
                { key: "Payées", count: totals.paidCount },
                { key: "Prévues", count: totals.plannedCount },
              ] as { key: ChargeFilter; count: number }[]
            ).map(({ key, count }) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  filter === key ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                {key} ({count})
              </button>
            ))}
          </div>

          {expenses.length > 0 && (
            <div className="relative flex-1 sm:max-w-xs">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Rechercher une charge..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-2xl border border-gray-200 bg-white text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30"
              />
            </div>
          )}
        </div>

        {/* Liste des charges */}
        {filteredExpenses.length > 0 ? (
          <div className="space-y-2.5">
            {filteredExpenses.map((exp) => {
              const paid = isPaid(exp.status);
              return (
                <article
                  key={exp.id}
                  className="bg-white rounded-3xl border border-gray-200/80 shadow-xs p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#b8924a]/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePaid(exp)}
                      title={paid ? "Marquer comme prévue (recréditer)" : "Marquer comme payée (déduire du budget)"}
                      className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        paid
                          ? "bg-emerald-600 text-white"
                          : "border-2 border-amber-400 bg-amber-50 text-amber-600 hover:bg-amber-100"
                      }`}
                    >
                      {paid ? <Check size={13} strokeWidth={3} /> : <Clock size={12} />}
                    </button>

                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-gray-900 break-words">{exp.description}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-gray-500">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                            paid ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {paid ? "Déduit du budget" : "Prévue · À payer"}
                        </span>
                        {exp.date && (
                          <span>
                            {new Date(`${exp.date}T12:00:00`).toLocaleDateString("fr-FR", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 pl-9 sm:pl-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100">
                    <p
                      className={`font-sans text-base font-extrabold tabular-nums whitespace-nowrap ${
                        paid ? "text-gray-900" : "text-amber-800"
                      }`}
                    >
                      {paid ? "− " : ""}
                      {formatFcfa(exp.amount)}
                    </p>

                    <div className="flex items-center gap-1">
                      {!paid && (
                        <button
                          type="button"
                          onClick={() => handleTogglePaid(exp)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          Déduire
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(exp)}
                        className="p-2 rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                        title="Modifier cette charge"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCharge(exp.id)}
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
        ) : (
          <div className="bg-white rounded-3xl border border-dashed border-[#b8924a]/40 p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center mx-auto">
              <Wallet size={22} />
            </div>
            <div className="space-y-1">
              <p className="font-serif text-lg text-gray-900">
                {expenses.length === 0 ? "Aucune charge enregistrée" : "Aucune charge dans ce filtre"}
              </p>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Ajoutez librement vos propres dépenses (traiteur, salle, tenue, décoration, imprévus…) : elles se déduisent automatiquement de votre budget initial.
              </p>
            </div>
            {expenses.length === 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {budgetInitial === 0 && (
                  <button
                    type="button"
                    onClick={startEditBudget}
                    className="px-4 py-2.5 rounded-full border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 text-xs font-bold cursor-pointer"
                  >
                    1. Définir mon budget
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAddModal("Payé")}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-black text-[#f0d999] text-xs font-bold cursor-pointer"
                >
                  <Plus size={14} /> Ajouter une charge
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Modale d'ajout / édition de charge libre */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingCharge) setModalOpen(false);
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden border border-gray-100">
            <div className="px-5 pt-5 pb-3 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-serif text-xl text-gray-900">
                {editingId ? "Modifier la charge" : "Nouvelle charge"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCharge} className="p-5 space-y-4 text-xs pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div>
                <label className="block font-bold text-gray-700 mb-1.5">Intitulé de la charge *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex : Traiteur, Location salle, Coiffure, Décoration..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1.5">Montant (FCFA) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    placeholder="Ex : 250000"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1.5">Date</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/35"
                  />
                </div>
              </div>

              {form.amount && !Number.isNaN(parsedModalAmount) && parsedModalAmount > 0 && (
                <p className="text-[11px] text-[#8f6f33] font-semibold -mt-2">
                  Montant saisi : {formatFcfa(parsedModalAmount)}
                </p>
              )}

              <div>
                <label className="block font-bold text-gray-700 mb-1.5">Statut</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, status: "Payé" })}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      form.status === "Payé"
                        ? "bg-emerald-50 border-emerald-500 text-emerald-800"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <CheckCircle2 size={14} />
                    <span>Payée (déduire)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, status: "À engager" })}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      form.status === "À engager"
                        ? "bg-amber-50 border-amber-500 text-amber-800"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <Clock size={14} />
                    <span>Prévue (à payer)</span>
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingCharge}
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingCharge || !form.description.trim() || !form.amount}
                  className="flex-1 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-[#f0d999] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  {savingCharge && <Loader2 size={14} className="animate-spin" />}
                  <span>{editingId ? "Enregistrer" : "Ajouter"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
