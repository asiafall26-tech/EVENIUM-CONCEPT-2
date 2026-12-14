"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Palette,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

export interface AdminDashboardKpis {
  validatedRevenueFcfa: number;
  validatedCount: number;
  waveRevenueFcfa: number;
  waveCount: number;
  omRevenueFcfa: number;
  omCount: number;
  toValidateCount: number;
  toValidateFcfa: number;
  pendingCount: number;
  pendingFcfa: number;
  trashedCount: number;
  totalClients: number;
  newClients7d: number;
  totalPrestataires: number;
  totalEvents: number;
  paidEventsCount: number;
}

export interface AdminOrderRow {
  id: string;
  invoiceRef: string;
  createdAt: string;
  paidAt: string | null;
  submittedAt: string | null;
  clientId: string | null;
  clientName: string;
  clientEmail: string;
  phone: string;
  eventId: string | null;
  eventName: string;
  modelName: string;
  modelThumbnail: string | null;
  plan: string;
  format: string;
  amount: number;
  method: string;
  methodLabel: string;
  status: "completed" | "to_validate" | "pending" | "failed";
}

export interface AdminRecentClientRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
  eventsCount: number;
  latestEventId: string | null;
  latestEventName: string;
  modelName: string;
  modelThumbnail: string | null;
  invoiceRefs: string[];
  paidAmount: number;
  status: "Payé" | "En attente" | "Refusé" | "Aucun achat";
}

export interface AdminTopModelRow {
  modelId: string;
  modelName: string;
  thumbnail: string | null;
  eventsCount: number;
  validatedRevenueFcfa: number;
}

interface Props {
  kpis: AdminDashboardKpis;
  orders: AdminOrderRow[];
  recentClients: AdminRecentClientRow[];
  topModels: AdminTopModelRow[];
  generatedAt: string;
}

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

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("fr-FR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function AdminOverviewDashboard({
  kpis,
  orders,
  recentClients,
  topModels,
  generatedAt,
}: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSync, setLastSync] = useState(() =>
    new Date(generatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  );

  const [activeTab, setActiveTab] = useState<"orders" | "clients" | "models">("orders");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "to_validate" | "completed" | "pending" | "failed">("all");
  const [methodFilter, setMethodFilter] = useState<"all" | "wave" | "orange_money">("all");

  useEffect(() => {
    setLastSync(
      new Date(generatedAt).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    );
  }, [generatedAt]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    router.refresh();
    setTimeout(() => setIsRefreshing(false), 700);
  };

  useEffect(() => {
    const channel = supabase
      .channel("admin_overview_realtime_v2")
      .on("postgres_changes", { event: "*", schema: "public", table: "paiements" }, () => router.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => router.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => router.refresh())
      .subscribe();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, 15000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [router, supabase]);

  const filteredOrders = useMemo(() => {
    const q = normalize(search);
    const qDigits = digitsOnly(search);

    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (methodFilter !== "all" && o.method !== methodFilter) return false;
      if (!q) return true;

      const textHit = [
        o.invoiceRef,
        o.clientName,
        o.clientEmail,
        o.phone,
        o.eventName,
        o.modelName,
        o.methodLabel,
        String(o.amount),
      ].some((f) => normalize(f).includes(q));

      if (textHit) return true;
      if (qDigits.length >= 3) {
        return digitsOnly(o.phone).includes(qDigits) || digitsOnly(o.invoiceRef).includes(qDigits);
      }
      return false;
    });
  }, [orders, search, statusFilter, methodFilter]);

  const filteredClients = useMemo(() => {
    const q = normalize(search);
    const qDigits = digitsOnly(search);

    return recentClients.filter((c) => {
      if (!q) return true;
      const textHit = [
        c.fullName,
        c.email,
        c.phone,
        c.latestEventName,
        c.modelName,
        ...c.invoiceRefs,
      ].some((f) => normalize(f).includes(q));
      if (textHit) return true;
      if (qDigits.length >= 3) {
        return digitsOnly(c.phone).includes(qDigits) || c.invoiceRefs.some((r) => digitsOnly(r).includes(qDigits));
      }
      return false;
    });
  }, [recentClients, search]);

  const filteredModels = useMemo(() => {
    const q = normalize(search);
    if (!q) return topModels;
    return topModels.filter((m) => normalize(m.modelName).includes(q));
  }, [topModels, search]);

  const handleExportCsv = () => {
    if (filteredOrders.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const statusText = (s: AdminOrderRow["status"]) =>
      s === "completed" ? "Validé" : s === "to_validate" ? "À valider" : s === "failed" ? "Refusé" : "En attente";
    const headers = ["Date", "N° Facture", "Client", "Email", "Téléphone", "Modèle", "Événement", "Compte", "Montant FCFA", "Statut"];
    const lines = [
      headers.map(esc).join(";"),
      ...filteredOrders.map((o) =>
        [
          formatShortDate(o.submittedAt || o.createdAt),
          o.invoiceRef,
          o.clientName,
          o.clientEmail,
          o.phone,
          o.modelName,
          o.eventName,
          o.methodLabel,
          o.amount,
          statusText(o.status),
        ]
          .map(esc)
          .join(";"),
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evenium-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* EN-TÊTE EXECUTIVE */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950">
              Tableau de bord Evenium
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              En direct · {lastSync}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Vue consolidée en temps réel : encaissements Wave &amp; Orange Money (hors corbeille), clients et modèles du site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin text-[#b8924a]" : ""} />
            Actualiser
          </button>
          <Link
            href="/admin/paiements"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1c140e] hover:bg-neutral-800 text-[#f0d999] text-xs font-bold shadow-xs"
          >
            <CreditCard size={14} />
            Paiements &amp; Compta
            {kpis.toValidateCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold">
                {kpis.toValidateCount}
              </span>
            )}
          </Link>
          <Link
            href="/admin/utilisateurs"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#c9a45e]/40 bg-[#faf7f2] hover:bg-[#f3ece0] text-[#7a5e2b] text-xs font-bold"
          >
            <Users size={14} />
            Utilisateurs
          </Link>
        </div>
      </div>

      {/* BANDEAU ACTION URGENTE SI PAIEMENTS À VALIDER */}
      {kpis.toValidateCount > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-[#fffbf2] to-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertCircle size={20} />
            </div>
            <div>
              <p className="text-sm font-bold text-amber-950">
                {kpis.toValidateCount} paiement{kpis.toValidateCount > 1 ? "s" : ""} Wave / Orange Money en attente de validation ({kpis.toValidateFcfa.toLocaleString("fr-FR")} FCFA)
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Des clients ont confirmé leur transfert et patientent pour l&apos;activation de leur invitation.
              </p>
            </div>
          </div>
          <Link
            href="/admin/paiements"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 shadow-xs"
          >
            Valider en 1 clic <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {/* 4 CARTES KPI PRINCIPALES (TEMPS RÉEL, HORS CORBEILLE) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1 : Chiffre d'affaires validé net */}
        <div
          className="rounded-3xl p-5 text-white border border-[#c9a45e]/40 shadow-md flex flex-col justify-between"
          style={{ backgroundColor: "#1c140e" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "#e8cf8a" }}>
              Encaissé net validé
            </span>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: "rgba(212,175,55,0.16)", color: "#f0d999" }}>
              <Wallet size={18} />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-2xl sm:text-3xl font-bold text-white">
              {kpis.validatedRevenueFcfa.toLocaleString("fr-FR")}{" "}
              <span className="text-xs font-sans font-semibold" style={{ color: "#d6c3a5" }}>FCFA</span>
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2.5 text-[11px]">
              <span className="px-2 py-0.5 rounded-full font-bold" style={{ backgroundColor: "rgba(29,161,242,0.2)", color: "#7cc8f8" }}>
                Wave : {kpis.waveRevenueFcfa.toLocaleString("fr-FR")} F
              </span>
              <span className="px-2 py-0.5 rounded-full font-bold" style={{ backgroundColor: "rgba(255,102,0,0.2)", color: "#ffb17a" }}>
                OM : {kpis.omRevenueFcfa.toLocaleString("fr-FR")} F
              </span>
            </div>
          </div>
        </div>

        {/* KPI 2 : Clients & Inscrits */}
        <Link
          href="/admin/utilisateurs"
          className="bg-white rounded-3xl p-5 border border-gray-200/90 hover:border-[#b8924a]/60 transition-all shadow-xs flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              Clients organisateurs
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#faf7f2] text-[#8f6f33] flex items-center justify-center group-hover:scale-105 transition-transform">
              <Users size={18} />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-3xl font-bold text-gray-950">{kpis.totalClients}</p>
            <div className="flex items-center justify-between mt-2 text-xs">
              <span className="text-emerald-700 font-semibold">
                +{kpis.newClients7d} cette semaine
              </span>
              <span className="text-gray-400 flex items-center gap-1">
                <Store size={12} /> {kpis.totalPrestataires} prestataires
              </span>
            </div>
          </div>
        </Link>

        {/* KPI 3 : Événements & Invitations */}
        <Link
          href="/admin/evenements"
          className="bg-white rounded-3xl p-5 border border-gray-200/90 hover:border-[#b8924a]/60 transition-all shadow-xs flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              Événements créés
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Calendar size={18} />
            </div>
          </div>
          <div className="mt-3">
            <p className="font-serif text-3xl font-bold text-gray-950">{kpis.totalEvents}</p>
            <div className="flex items-center justify-between mt-2 text-xs">
              <span className="text-gray-600 font-medium">
                {kpis.validatedCount} facture{kpis.validatedCount > 1 ? "s" : ""} validée{kpis.validatedCount > 1 ? "s" : ""}
              </span>
              <span className="text-[#8f6f33] font-bold group-hover:underline">Voir →</span>
            </div>
          </div>
        </Link>

        {/* KPI 4 : En attente & Corbeille */}
        <Link
          href="/admin/paiements"
          className="bg-white rounded-3xl p-5 border border-gray-200/90 hover:border-[#b8924a]/60 transition-all shadow-xs flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              Paiements en attente
            </span>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${kpis.toValidateCount > 0 ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-500"}`}>
              <Clock size={18} />
            </div>
          </div>
          <div className="mt-3">
            <p className={`font-serif text-3xl font-bold ${kpis.toValidateCount > 0 ? "text-amber-600" : "text-gray-950"}`}>
              {kpis.pendingFcfa.toLocaleString("fr-FR")}{" "}
              <span className="text-xs font-sans font-semibold text-gray-400">FCFA</span>
            </p>
            <div className="flex items-center justify-between mt-2 text-xs">
              <span className="text-gray-600">
                {kpis.pendingCount} en cours
              </span>
              {kpis.trashedCount > 0 && (
                <span className="inline-flex items-center gap-1 text-gray-400">
                  <Trash2 size={11} /> {kpis.trashedCount} corbeille
                </span>
              )}
            </div>
          </div>
        </Link>
      </div>

      {/* BARRE D'ONGLETS + RECHERCHE GLOBALE PAR N° FACTURE / MODÈLE / CLIENT */}
      <div className="bg-white rounded-3xl border border-gray-200/90 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex flex-wrap p-1 rounded-2xl bg-gray-100 border border-gray-200/70 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === "orders" ? "bg-white text-black shadow-xs" : "text-gray-600 hover:text-black"
                }`}
              >
                <CreditCard size={14} />
                Commandes &amp; Factures ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("clients")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === "clients" ? "bg-white text-black shadow-xs" : "text-gray-600 hover:text-black"
                }`}
              >
                <Users size={14} />
                Clients ({recentClients.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("models")}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === "models" ? "bg-white text-black shadow-xs" : "text-gray-600 hover:text-black"
                }`}
              >
                <Palette size={14} />
                Modèles populaires ({topModels.length})
              </button>
            </div>

            {activeTab === "orders" && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
              >
                <Download size={13} className="text-[#8f6f33]" />
                Exporter CSV
              </button>
            )}
          </div>

          {/* Recherche + Filtres */}
          <div className="flex flex-col md:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher par N° facture (EV-...), client, téléphone, modèle du site..."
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

            {activeTab === "orders" && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  aria-label="Filtrer par statut"
                  className="px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs font-bold text-gray-800 outline-none cursor-pointer"
                >
                  <option value="all">Tous statuts</option>
                  <option value="to_validate">À valider</option>
                  <option value="completed">Validés</option>
                  <option value="pending">En attente</option>
                  <option value="failed">Refusés</option>
                </select>
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
                  aria-label="Filtrer par compte"
                  className="px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs font-bold text-gray-800 outline-none cursor-pointer"
                >
                  <option value="all">Wave &amp; OM</option>
                  <option value="wave">Wave uniquement</option>
                  <option value="orange_money">Orange Money</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* CONTENU ONGLET 1 : COMMANDES & FACTURES */}
        {activeTab === "orders" && (
          <div className="divide-y divide-gray-100">
            {filteredOrders.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <CheckCircle2 size={32} className="mx-auto text-gray-300" />
                <p className="text-sm font-semibold text-gray-700">Aucune commande ne correspond à vos filtres.</p>
                <p className="text-xs text-gray-400">Essayez un autre numéro de facture (ex. EV-289387) ou réinitialisez la recherche.</p>
              </div>
            ) : (
              filteredOrders.slice(0, 50).map((o) => {
                const isWave = o.method === "wave";
                const isOm = o.method === "orange_money";
                return (
                  <div
                    key={o.id}
                    className="p-4 sm:px-5 hover:bg-[#faf7f2]/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {o.modelThumbnail ? (
                        <div className="w-11 h-14 rounded-xl overflow-hidden border border-gray-200 shrink-0 bg-gray-100">
                          <img src={o.modelThumbnail} alt={o.modelName} className="w-full h-full object-cover" />
                        </div>
                      ) : (
                        <div className="w-11 h-14 rounded-xl border border-[#eadfca] bg-[#faf7f2] text-[#8f6f33] flex items-center justify-center shrink-0">
                          <Sparkles size={18} />
                        </div>
                      )}

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-[#1c140e] text-[#f0d999]">
                            {o.invoiceRef}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isWave
                                ? "bg-[#E8F5FD] text-[#0b6ea9]"
                                : isOm
                                  ? "bg-[#FFF2E8] text-[#c74f00]"
                                  : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {o.methodLabel}
                          </span>
                          {o.status === "completed" && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 size={10} /> Validé
                            </span>
                          )}
                          {o.status === "to_validate" && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                              <Clock size={10} /> À valider
                            </span>
                          )}
                          {o.status === "pending" && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                              En attente
                            </span>
                          )}
                          {o.status === "failed" && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                              <XCircle size={10} /> Refusé
                            </span>
                          )}
                          <span className="text-[11px] text-gray-400">{formatShortDate(o.submittedAt || o.createdAt)}</span>
                        </div>

                        <p className="text-sm font-bold text-gray-950 truncate">
                          {o.modelName}
                          {o.eventName && o.eventName !== o.modelName && (
                            <span className="font-normal text-gray-500"> · {o.eventName}</span>
                          )}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-600">
                          {o.clientId ? (
                            <Link href={`/admin/utilisateurs/${o.clientId}`} className="font-semibold text-gray-900 hover:text-[#8f6f33] hover:underline">
                              {o.clientName}
                            </Link>
                          ) : (
                            <span className="font-semibold text-gray-900">{o.clientName}</span>
                          )}
                          {o.clientEmail && <span className="text-gray-400">{o.clientEmail}</span>}
                          {o.phone && <span className="font-mono text-[11px] bg-gray-100 px-1.5 py-0.5 rounded text-gray-700">{o.phone}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:flex-col md:items-end gap-1.5 shrink-0 pl-14 md:pl-0">
                      <p className="font-serif text-lg sm:text-xl font-bold text-gray-950">
                        {o.amount.toLocaleString("fr-FR")}{" "}
                        <span className="text-[11px] font-sans font-semibold text-gray-400">FCFA</span>
                      </p>
                      <div className="flex items-center gap-2">
                        {o.status === "to_validate" && (
                          <Link
                            href="/admin/paiements"
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                          >
                            Valider →
                          </Link>
                        )}
                        {o.eventId && (
                          <Link
                            href={`/admin/evenements/${o.eventId}`}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8f6f33] hover:underline"
                          >
                            Événement <ExternalLink size={11} />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* CONTENU ONGLET 2 : CLIENTS RÉCENTS */}
        {activeTab === "clients" && (
          <div className="divide-y divide-gray-100">
            {filteredClients.length === 0 ? (
              <div className="p-12 text-center text-sm text-gray-500">Aucun client trouvé pour cette recherche.</div>
            ) : (
              filteredClients.slice(0, 40).map((c) => (
                <div
                  key={c.id}
                  className="p-4 sm:px-5 hover:bg-[#faf7f2]/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Link
                      href={`/admin/utilisateurs/${c.id}`}
                      className="w-10 h-10 rounded-xl bg-[#1c140e] text-[#f0d999] flex items-center justify-center font-serif font-bold text-sm shrink-0"
                    >
                      {c.fullName.charAt(0).toUpperCase()}
                    </Link>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/admin/utilisateurs/${c.id}`} className="font-bold text-sm text-gray-950 hover:text-[#8f6f33]">
                          {c.fullName}
                        </Link>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            c.status === "Payé"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : c.status === "En attente"
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : c.status === "Refusé"
                                  ? "bg-red-50 text-red-700 border border-red-200"
                                  : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {c.status}
                        </span>
                        {c.invoiceRefs.slice(0, 2).map((ref) => (
                          <span key={ref} className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-900 text-[#f0d999]">
                            {ref}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-gray-500 truncate">
                        {c.email}
                        {c.phone ? ` · ${c.phone}` : ""}
                      </p>
                      <p className="text-xs text-gray-700 truncate">
                        Modèle : <strong>{c.modelName}</strong>
                        {c.eventsCount > 0 ? ` · ${c.eventsCount} événement(s)` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 pl-13 sm:pl-0 shrink-0">
                    <div className="text-right">
                      <p className="font-serif text-base font-bold text-gray-950">
                        {c.paidAmount.toLocaleString("fr-FR")} <span className="text-[10px] font-sans text-gray-400">FCFA</span>
                      </p>
                      <p className="text-[11px] text-gray-400">Inscrit le {new Date(c.createdAt).toLocaleDateString("fr-FR")}</p>
                    </div>
                    <Link
                      href={`/admin/utilisateurs/${c.id}`}
                      className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800"
                    >
                      Fiche →
                    </Link>
                  </div>
                </div>
              ))
            )}
            <div className="p-3.5 bg-gray-50/70 text-center">
              <Link href="/admin/utilisateurs" className="text-xs font-bold text-[#8f6f33] hover:underline">
                Voir tous les utilisateurs et filtrer par modèle ou facture →
              </Link>
            </div>
          </div>
        )}

        {/* CONTENU ONGLET 3 : TOP MODÈLES DU SITE */}
        {activeTab === "models" && (
          <div className="p-4 sm:p-5">
            {filteredModels.length === 0 ? (
              <div className="p-8 text-center text-sm text-gray-500">Aucun modèle utilisé pour le moment.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredModels.map((m, idx) => (
                  <div
                    key={m.modelId}
                    className="rounded-2xl border border-gray-200/90 p-3.5 flex items-center gap-3.5 hover:border-[#b8924a]/60 transition-colors bg-white"
                  >
                    <div className="relative w-12 h-16 rounded-xl overflow-hidden border border-gray-200 shrink-0 bg-[#faf7f2]">
                      {m.thumbnail ? (
                        <img src={m.thumbnail} alt={m.modelName} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#8f6f33]">
                          <Sparkles size={18} />
                        </div>
                      )}
                      <span className="absolute top-1 left-1 w-5 h-5 rounded-md bg-black/80 text-[#f0d999] text-[10px] font-bold flex items-center justify-center">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-gray-950 truncate">{m.modelName}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {m.eventsCount} événement{m.eventsCount > 1 ? "s" : ""} créé{m.eventsCount > 1 ? "s" : ""}
                      </p>
                      <p className="text-xs font-bold text-emerald-700 mt-1 flex items-center gap-1">
                        <TrendingUp size={12} />
                        {m.validatedRevenueFcfa.toLocaleString("fr-FR")} FCFA encaissés
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
