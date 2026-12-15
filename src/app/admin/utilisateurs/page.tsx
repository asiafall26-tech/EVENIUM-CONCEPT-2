"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  CheckCircle2,
  Download,
  Eye,
  Palette,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import {
  deleteUserAccount,
  getClientsWithStats,
  toggleUserSuspension,
  type AdminClientRow,
} from "../admin-actions";

function normalize(v?: string | null): string {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function digitsOnly(v?: string | null): string {
  return String(v || "").replace(/\D/g, "");
}

export default function AdminUtilisateursPage() {
  const [clients, setClients] = useState<AdminClientRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending" | "none">("all");
  const [modelFilter, setModelFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const supabase = useMemo(() => createClient(), []);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchUsers = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    try {
      const { data } = await getClientsWithStats();
      if (data) setClients(data);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers(false);

    const channel = supabase
      .channel("admin_users_realtime_v3")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => fetchUsers(false))
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => fetchUsers(false))
      .on("postgres_changes", { event: "*", schema: "public", table: "paiements" }, () => fetchUsers(false))
      .subscribe();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") fetchUsers(false);
    }, 15000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [fetchUsers, supabase]);

  const copyText = (val: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    showToast(true, `Copié : ${val}`);
  };

  const handleSuspend = async (c: AdminClientRow) => {
    const actionWord = c.is_suspended ? "réactiver" : "suspendre";
    if (!confirm(`${actionWord} ${c.full_name} ?`)) return;
    setBusyId(c.id);
    const result = await toggleUserSuspension(c.id, c.is_suspended ? "suspendu" : "actif");
    setBusyId(null);
    if (result.success) {
      showToast(true, result.status === "suspendu" ? "Compte suspendu." : "Compte réactivé.");
      fetchUsers(true);
    } else {
      showToast(false, result.error || "Erreur.");
    }
  };

  const handleDelete = async (c: AdminClientRow) => {
    if (!confirm(`Supprimer définitivement ${c.full_name} ?`)) return;
    setBusyId(c.id);
    const result = await deleteUserAccount(c.id);
    setBusyId(null);
    if (result.success) {
      showToast(true, "Compte supprimé.");
      fetchUsers(true);
    } else {
      showToast(false, result.error || "Erreur.");
    }
  };

  const availableModels = useMemo(() => {
    const set = new Set<string>();
    for (const c of clients) {
      if (c.model_name && c.model_name !== "Aucun modèle") set.add(c.model_name);
      for (const m of c.models_used || []) {
        if (m && m !== "Aucun modèle") set.add(m);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
  }, [clients]);

  const stats = useMemo(() => {
    const total = clients.length;
    const paid = clients.filter((c) => c.purchase_status === "Payé").length;
    const pending = clients.filter((c) => c.purchase_status === "En attente").length;
    const totalPaidFcfa = clients.reduce((sum, c) => sum + (c.purchase_amount || 0), 0);
    return { total, paid, pending, totalPaidFcfa };
  }, [clients]);

  const filteredClients = useMemo(() => {
    const q = normalize(search);
    const qDigits = digitsOnly(search);

    return clients.filter((c) => {
      if (statusFilter === "paid" && c.purchase_status !== "Payé") return false;
      if (statusFilter === "pending" && c.purchase_status !== "En attente") return false;
      if (statusFilter === "none" && c.purchase_status !== "Aucun achat") return false;

      if (modelFilter !== "all") {
        const hasModel = c.model_name === modelFilter || (c.models_used || []).includes(modelFilter);
        if (!hasModel) return false;
      }

      if (!q) return true;

      const textHit = [
        c.full_name,
        c.email,
        c.phone,
        c.model_name,
        ...(c.models_used || []),
        c.latest_event_name,
        ...(c.invoice_refs || []),
      ].some((f) => normalize(f).includes(q));

      if (textHit) return true;
      if (qDigits.length >= 3) {
        if (digitsOnly(c.phone).includes(qDigits)) return true;
        if ((c.invoice_refs || []).some((ref) => digitsOnly(ref).includes(qDigits))) return true;
      }
      return false;
    });
  }, [clients, search, statusFilter, modelFilter]);

  const hasActiveFilters = Boolean(search.trim() || statusFilter !== "all" || modelFilter !== "all");

  const handleExportCsv = () => {
    if (filteredClients.length === 0) return showToast(false, "Rien à exporter.");
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = ["Client", "Email", "Tél", "Factures", "Modèle", "Statut", "Payé FCFA"];
    const lines = [
      headers.map(esc).join(";"),
      ...filteredClients.map((c) =>
        [
          c.full_name,
          c.email,
          c.phone,
          (c.invoice_refs || []).join(" / "),
          c.model_name,
          c.purchase_status,
          c.purchase_amount,
        ]
          .map(esc)
          .join(";"),
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evenium-clients-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(true, `CSV exporté (${filteredClients.length}).`);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-5 animate-in fade-in duration-300">
      {/* EN-TÊTE COURT */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 flex items-center gap-2">
          <Users size={24} className="text-[#b8924a]" />
          Clients
        </h1>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportCsv}
            title="Exporter CSV"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
          >
            <Download size={14} className="text-[#8f6f33]" />
            <span className="hidden sm:inline">CSV</span>
          </button>
          <button
            type="button"
            onClick={() => fetchUsers(true)}
            disabled={isRefreshing}
            aria-label="Actualiser"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin text-[#b8924a]" : ""} />
          </button>
        </div>
      </div>

      {/* TOAST */}
      {toast && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
            toast.ok ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {toast.ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* 4 CHIFFRES COMPACTS (2×2) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Clients</p>
          <p className="font-serif text-2xl font-bold text-gray-950 mt-0.5">{stats.total}</p>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200/80 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Payés</p>
          <p className="font-serif text-2xl font-bold text-emerald-700 mt-0.5">{stats.paid}</p>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200/80 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">En attente</p>
          <p className="font-serif text-2xl font-bold text-amber-600 mt-0.5">{stats.pending}</p>
        </div>
        <div className="rounded-2xl border border-[#c9a45e]/40 p-3.5 text-white" style={{ backgroundColor: "#1c140e" }}>
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "#e8cf8a" }}>Encaissé</p>
          <p className="font-serif text-xl sm:text-2xl font-bold text-white mt-0.5">
            {stats.totalPaidFcfa.toLocaleString("fr-FR")} <span className="text-[11px] font-sans" style={{ color: "#d6c3a5" }}>F</span>
          </p>
        </div>
      </div>

      {/* RECHERCHE (FACTURE / CLIENT / MODÈLE) + FILTRES COURTS */}
      <div className="bg-white rounded-2xl border border-gray-200/90 p-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="N° facture (EV-...), client, tél, modèle..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40 outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Effacer"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 shrink-0 sm:w-52">
            <Palette size={14} className="text-[#8f6f33] shrink-0" />
            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              aria-label="Modèle"
              className="w-full bg-transparent text-xs font-bold text-gray-800 outline-none cursor-pointer"
            >
              <option value="all">Tous les modèles</option>
              {availableModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: `Tous (${clients.length})` },
                { id: "paid", label: `Payés (${stats.paid})` },
                { id: "pending", label: `Attente (${stats.pending})` },
                { id: "none", label: `Sans achat` },
              ] as const
            ).map((f) => {
              const active = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  style={active ? { backgroundColor: "#1c140e", color: "#f0d999", borderColor: "#1c140e" } : undefined}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    active ? "" : "bg-gray-50 border-gray-200 text-gray-700"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
                setModelFilter("all");
              }}
              className="text-xs font-bold text-[#8f6f33] hover:underline cursor-pointer"
            >
              Effacer
            </button>
          )}
        </div>
      </div>

      {/* LISTE DES CLIENTS (COMPACTE & LISIBLE MOBILE) */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center">
          <RefreshCw className="w-6 h-6 mx-auto text-[#b8924a] animate-spin" />
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
          <ShieldAlert size={28} className="mx-auto text-gray-300 mb-1.5" />
          <p className="text-sm font-semibold text-gray-600">Aucun client trouvé.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredClients.map((c) => {
            const isPaid = c.purchase_status === "Payé";
            const isPending = c.purchase_status === "En attente";

            return (
              <div
                key={c.id}
                className={`bg-white rounded-2xl border p-3.5 sm:p-4 space-y-2.5 ${
                  c.is_suspended ? "border-red-200 bg-red-50/20" : "border-gray-200/90"
                }`}
              >
                {/* Ligne 1 : Identité + Montant */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Link
                      href={`/admin/utilisateurs/${c.id}`}
                      style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                      className="w-9 h-9 rounded-xl flex items-center justify-center font-serif font-bold text-sm shrink-0"
                    >
                      {(c.full_name || "U").charAt(0).toUpperCase()}
                    </Link>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/admin/utilisateurs/${c.id}`}
                          className="font-bold text-sm text-gray-950 hover:text-[#8f6f33] truncate"
                        >
                          {c.full_name}
                        </Link>
                        {c.is_suspended && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">Suspendu</span>
                        )}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isPaid
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : isPending
                                ? "bg-amber-100 text-amber-900"
                                : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {c.purchase_status}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 truncate">
                        {c.email}
                        {c.phone ? ` · ${c.phone}` : ""}
                      </p>
                    </div>
                  </div>

                  <p className="font-serif text-base sm:text-lg font-bold text-gray-950 shrink-0">
                    {c.purchase_amount.toLocaleString("fr-FR")} <span className="text-[10px] font-sans text-gray-400">F</span>
                  </p>
                </div>

                {/* Ligne 2 : Vrai modèle du site + Factures EV-... */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {c.model_name !== "Aucun modèle" && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#faf7f2] border border-[#eadfca] text-xs font-bold text-gray-900">
                      <Sparkles size={11} className="text-[#8f6f33]" />
                      {c.model_name}
                    </span>
                  )}
                  {(c.invoice_refs || []).slice(0, 3).map((ref) => (
                    <button
                      key={ref}
                      type="button"
                      onClick={() => copyText(ref)}
                      title="Copier"
                      style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold px-2 py-1 rounded-lg cursor-pointer"
                    >
                      <Receipt size={10} />
                      {ref}
                    </button>
                  ))}
                  {(c.invoice_refs || []).length > 3 && (
                    <Link
                      href={`/admin/utilisateurs/${c.id}`}
                      className="text-[10px] font-bold px-2 py-1 rounded-lg bg-gray-100 text-gray-600"
                    >
                      +{c.invoice_refs.length - 3}
                    </Link>
                  )}
                </div>

                {/* Ligne 3 : Actions compactes */}
                <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                  <span className="text-[11px] text-gray-400">
                    {new Date(c.created_at).toLocaleDateString("fr-FR")}
                    {c.events_count > 0 ? ` · ${c.events_count} évén.` : ""}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/admin/utilisateurs/${c.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#faf7f2] border border-[#eadfca] text-[#7a5e2b] text-xs font-bold"
                    >
                      <Eye size={13} /> Dossier
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleSuspend(c)}
                      title={c.is_suspended ? "Réactiver" : "Suspendre"}
                      className="p-1.5 rounded-xl border border-gray-200 text-gray-500 hover:text-orange-600 hover:bg-orange-50 cursor-pointer"
                    >
                      {c.is_suspended ? <RotateCcw size={14} /> : <Ban size={14} />}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleDelete(c)}
                      title="Supprimer"
                      className="p-1.5 rounded-xl border border-gray-200 text-gray-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
