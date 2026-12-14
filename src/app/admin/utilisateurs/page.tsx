"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Mail,
  Palette,
  Phone,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  Wallet,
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
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending" | "none" | "suspended">("all");
  const [modelFilter, setModelFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string>("");
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const supabase = useMemo(() => createClient(), []);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchUsers = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    try {
      const { data } = await getClientsWithStats();
      if (data) setClients(data);
      setLastSync(
        new Date().toLocaleTimeString("fr-FR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers(false);

    const channel = supabase
      .channel("admin_users_realtime_v2")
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

  const copyText = (val: string, label: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    showToast(true, `${label} copié : ${val}`);
  };

  const handleSuspend = async (c: AdminClientRow) => {
    const currentStatus = c.is_suspended ? "suspendu" : "actif";
    const actionWord = c.is_suspended ? "réactiver" : "suspendre";
    if (!confirm(`Voulez-vous vraiment ${actionWord} le compte de ${c.full_name} ?`)) return;

    setBusyId(c.id);
    const result = await toggleUserSuspension(c.id, currentStatus);
    setBusyId(null);
    if (result.success) {
      showToast(true, `Compte ${result.status === "suspendu" ? "suspendu" : "réactivé"} avec succès.`);
      fetchUsers(true);
    } else {
      showToast(false, result.error || "Erreur lors de la mise à jour du compte.");
    }
  };

  const handleDelete = async (c: AdminClientRow) => {
    if (
      !confirm(
        `Attention : supprimer définitivement le compte de ${c.full_name} (${c.email}) ? Cette action est irréversible.`,
      )
    ) {
      return;
    }
    setBusyId(c.id);
    const result = await deleteUserAccount(c.id);
    setBusyId(null);
    if (result.success) {
      showToast(true, `Compte ${c.full_name} supprimé définitivement.`);
      fetchUsers(true);
    } else {
      showToast(false, result.error || "Erreur lors de la suppression.");
    }
  };

  // Liste dynamique des vrais noms de modèles du site utilisés par les clients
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

  // KPIs temps réel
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
      if (statusFilter === "suspended" && !c.is_suspended) return false;

      if (modelFilter !== "all") {
        const hasModel =
          c.model_name === modelFilter || (c.models_used || []).includes(modelFilter);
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
        c.payment_method,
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
    if (filteredClients.length === 0) {
      showToast(false, "Aucun utilisateur à exporter.");
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Client",
      "Email",
      "Téléphone",
      "N° Factures",
      "Modèle (Nom du site)",
      "Événement",
      "Statut paiement",
      "Canal",
      "Total payé (FCFA)",
      "Inscription",
    ];
    const lines = [
      headers.map(esc).join(";"),
      ...filteredClients.map((c) =>
        [
          c.full_name,
          c.email,
          c.phone,
          (c.invoice_refs || []).join(" / "),
          c.model_name,
          c.latest_event_name,
          c.purchase_status,
          c.payment_method || "",
          c.purchase_amount,
          new Date(c.created_at).toLocaleDateString("fr-FR"),
        ]
          .map(esc)
          .join(";"),
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evenium-utilisateurs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(true, `Export téléchargé (${filteredClients.length} client(s)).`);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 animate-in fade-in duration-300">
      {/* EN-TÊTE */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 flex items-center gap-2.5">
              <Users size={26} className="text-[#b8924a]" />
              Utilisateurs &amp; Clients
            </h1>
            {lastSync && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Actualisé · {lastSync}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Suivi en temps réel des organisateurs, des vrais modèles choisis sur le site et de leurs numéros de facture.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchUsers(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin text-[#b8924a]" : ""} />
            Actualiser
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
          >
            <Download size={14} className="text-[#8f6f33]" />
            Exporter CSV
          </button>
        </div>
      </div>

      {/* TOAST */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
            toast.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {toast.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* 4 CARTES KPI CLIENTS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Total clients</p>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 mt-1">{stats.total}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Comptes organisateurs</p>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200/80 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Clients payés</p>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-emerald-700 mt-1">{stats.paid}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Au moins 1 facture validée</p>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200/80 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">En attente</p>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-amber-600 mt-1">{stats.pending}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Paiement à confirmer</p>
        </div>
        <div
          className="rounded-2xl border border-[#c9a45e]/40 p-4 text-white"
          style={{ backgroundColor: "#1c140e" }}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "#e8cf8a" }}>
              Encaissé clients
            </p>
            <Wallet size={15} style={{ color: "#f0d999" }} />
          </div>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-white mt-1">
            {stats.totalPaidFcfa.toLocaleString("fr-FR")}{" "}
            <span className="text-xs font-sans font-semibold" style={{ color: "#d6c3a5" }}>F</span>
          </p>
          <p className="text-[11px] mt-0.5" style={{ color: "#bfb2a0" }}>Hors corbeille</p>
        </div>
      </div>

      {/* BARRE DE RECHERCHE (N° FACTURE / CLIENT / MODÈLE) & FILTRES */}
      <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par N° facture (EV-...), nom, email, téléphone ou modèle du site..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40 focus:border-[#b8924a] outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Filtre par vrai modèle du site */}
          <div className="relative shrink-0">
            <Palette size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8f6f33] pointer-events-none" />
            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              aria-label="Filtrer par modèle"
              className="w-full md:w-56 pl-8 pr-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs font-bold text-gray-800 focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40 outline-none cursor-pointer"
            >
              <option value="all">Tous les modèles du site</option>
              {availableModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Puces de statut */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: `Tous (${clients.length})` },
                { id: "paid", label: `Payés (${stats.paid})` },
                { id: "pending", label: `En attente (${stats.pending})` },
                { id: "none", label: `Sans achat (${clients.filter((c) => c.purchase_status === "Aucun achat").length})` },
                { id: "suspended", label: `Suspendus (${clients.filter((c) => c.is_suspended).length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  statusFilter === f.id
                    ? "bg-[#1c140e] text-[#f0d999]"
                    : "bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100"
                }`}
              >
                {f.label}
              </button>
            ))}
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
              Réinitialiser ({filteredClients.length} résultat{filteredClients.length > 1 ? "s" : ""})
            </button>
          )}
        </div>
      </div>

      {/* LISTE DES UTILISATEURS (CARTES RESPONSIVES & LISIBLES) */}
      {isLoading ? (
        <div className="bg-white rounded-3xl border border-gray-200 p-14 text-center space-y-2">
          <RefreshCw className="w-7 h-7 mx-auto text-[#b8924a] animate-spin" />
          <p className="text-xs text-gray-500 font-medium">Synchronisation des comptes clients…</p>
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="bg-white rounded-3xl border border-gray-200 p-12 text-center space-y-2">
          <ShieldAlert size={34} className="mx-auto text-gray-300" />
          <p className="text-sm font-bold text-gray-700">Aucun client trouvé.</p>
          <p className="text-xs text-gray-400">
            {hasActiveFilters
              ? "Essayez un autre numéro de facture (ex. EV-289387), un autre modèle ou réinitialisez les filtres."
              : "Les nouveaux clients inscrits apparaîtront automatiquement ici."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredClients.map((c) => {
            const isPaid = c.purchase_status === "Payé";
            const isPending = c.purchase_status === "En attente";
            const isFailed = c.purchase_status === "Refusé";

            return (
              <div
                key={c.id}
                className={`bg-white rounded-2xl border p-4 sm:p-5 transition-all hover:border-[#b8924a]/60 ${
                  c.is_suspended
                    ? "border-red-200 bg-red-50/20"
                    : isPending
                      ? "border-amber-200/90"
                      : "border-gray-200/90"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* COLONNE GAUCHE : IDENTITÉ + FACTURES + MODÈLE DU SITE */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <Link
                      href={`/admin/utilisateurs/${c.id}`}
                      className="w-11 h-11 rounded-2xl bg-[#1c140e] text-[#f0d999] flex items-center justify-center font-serif font-bold text-base shrink-0 hover:ring-2 hover:ring-[#b8924a] transition-all"
                    >
                      {c.full_name ? c.full_name.charAt(0).toUpperCase() : "U"}
                    </Link>

                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Nom + Statut + Factures EV-... */}
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/utilisateurs/${c.id}`}
                          className="font-bold text-sm sm:text-base text-gray-950 hover:text-[#8f6f33] transition-colors truncate"
                        >
                          {c.full_name || "Client Organisateur"}
                        </Link>

                        {c.is_suspended && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
                            Suspendu
                          </span>
                        )}

                        {isPaid && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 size={10} /> Payé{c.payment_method ? ` · ${c.payment_method}` : ""}
                          </span>
                        )}
                        {isPending && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                            <Clock size={10} /> En attente{c.payment_method ? ` · ${c.payment_method}` : ""}
                          </span>
                        )}
                        {isFailed && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                            <XCircle size={10} /> Refusé
                          </span>
                        )}
                        {!isPaid && !isPending && !isFailed && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
                            Aucun achat
                          </span>
                        )}

                        {/* Badges N° de Facture */}
                        {(c.invoice_refs || []).map((ref) => (
                          <button
                            key={ref}
                            type="button"
                            onClick={() => copyText(ref, "N° facture")}
                            title="Cliquer pour copier le N° de facture"
                            className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-[#241b13] text-[#f0d999] hover:bg-black cursor-pointer"
                          >
                            <Receipt size={10} />
                            {ref}
                          </button>
                        ))}
                      </div>

                      {/* Coordonnées */}
                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-gray-500">
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <Mail size={12} className="text-gray-400 shrink-0" />
                          <span className="truncate">{c.email}</span>
                          <button
                            type="button"
                            onClick={() => copyText(c.email, "Email")}
                            className="text-gray-400 hover:text-black p-0.5 cursor-pointer"
                            title="Copier l'email"
                          >
                            <Copy size={11} />
                          </button>
                        </span>
                        {c.phone && (
                          <span className="inline-flex items-center gap-1 font-mono text-gray-700 bg-gray-100 px-2 py-0.5 rounded-md text-[11px]">
                            <Phone size={11} className="text-gray-400" />
                            {c.phone}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] text-gray-400">
                          <Calendar size={11} />
                          Inscrit le {new Date(c.created_at).toLocaleDateString("fr-FR")}
                        </span>
                      </div>

                      {/* Vrai Modèle du site + Événement */}
                      {(c.events_count > 0 || c.model_name !== "Aucun modèle") && (
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#faf7f2] border border-[#eadfca]">
                            {c.model_thumbnail ? (
                              <img
                                src={c.model_thumbnail}
                                alt={c.model_name}
                                className="w-6 h-8 rounded object-cover border border-gray-200 shrink-0"
                              />
                            ) : (
                              <Sparkles size={13} className="text-[#8f6f33] shrink-0" />
                            )}
                            <div className="text-xs leading-tight">
                              <span className="font-bold text-gray-900">{c.model_name}</span>
                              {c.plan !== "—" && (
                                <span className="text-[11px] text-[#7a5e2b] ml-1.5">
                                  · {c.plan} ({c.format})
                                </span>
                              )}
                            </div>
                          </div>

                          {c.latest_event_id ? (
                            <Link
                              href={`/admin/evenements/${c.latest_event_id}`}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 hover:text-[#8f6f33] hover:underline"
                            >
                              <Calendar size={12} className="text-[#8f6f33]" />
                              {c.latest_event_name}
                              {c.events_count > 1 && (
                                <span className="text-[11px] text-gray-400 font-normal">
                                  (+{c.events_count - 1} autre{c.events_count > 2 ? "s" : ""})
                                </span>
                              )}
                            </Link>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* COLONNE DROITE : MONTANT + ACTIONS */}
                  <div className="flex items-center justify-between lg:flex-col lg:items-end gap-2.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-gray-100">
                    <div className="lg:text-right">
                      <p className="font-serif text-lg sm:text-xl font-bold text-gray-950">
                        {c.purchase_amount.toLocaleString("fr-FR")}{" "}
                        <span className="text-[11px] font-sans font-semibold text-gray-400">FCFA</span>
                      </p>
                      {c.pending_amount > 0 && (
                        <p className="text-[11px] font-semibold text-amber-700">
                          +{c.pending_amount.toLocaleString("fr-FR")} F en attente
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/admin/utilisateurs/${c.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#faf7f2] border border-[#eadfca] hover:bg-[#f2e8d5] text-[#7a5e2b] text-xs font-bold transition-colors"
                      >
                        <Eye size={13} />
                        Dossier
                      </Link>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleSuspend(c)}
                        title={c.is_suspended ? "Réactiver le compte" : "Suspendre le compte"}
                        className={`p-2 rounded-xl border transition-colors disabled:opacity-50 cursor-pointer ${
                          c.is_suspended
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "border-gray-200 bg-white text-gray-500 hover:text-orange-600 hover:bg-orange-50 hover:border-orange-200"
                        }`}
                      >
                        {c.is_suspended ? <RotateCcw size={15} /> : <Ban size={15} />}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleDelete(c)}
                        title="Supprimer définitivement ce compte"
                        className="p-2 rounded-xl border border-gray-200 bg-white text-gray-500 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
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
