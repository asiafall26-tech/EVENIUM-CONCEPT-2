"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Clock,
  CreditCard,
  Palette,
  RefreshCw,
  Sparkles,
  Users,
  Wallet,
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

export default function AdminOverviewDashboard({
  kpis,
  orders,
  topModels,
  generatedAt,
}: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSync, setLastSync] = useState(() =>
    new Date(generatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
  );

  useEffect(() => {
    setLastSync(
      new Date(generatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
    );
  }, [generatedAt]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    router.refresh();
    setTimeout(() => setIsRefreshing(false), 600);
  };

  useEffect(() => {
    const channel = supabase
      .channel("admin_overview_recap")
      .on("postgres_changes", { event: "*", schema: "public", table: "paiements" }, () => router.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => router.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => router.refresh())
      .subscribe();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [router, supabase]);

  const latestOrders = orders.slice(0, 4);
  const bestModels = topModels.slice(0, 4);

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* EN-TÊTE ULTRA-COURT */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950">Accueil</h1>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {lastSync}
          </span>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          aria-label="Actualiser"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
        >
          <RefreshCw size={14} className={isRefreshing ? "animate-spin text-[#b8924a]" : ""} />
          <span className="hidden sm:inline">Actualiser</span>
        </button>
      </div>

      {/* ALERTE COMPACTE SI PAIEMENTS À VALIDER */}
      {kpis.toValidateCount > 0 && (
        <Link
          href="/admin/paiements"
          className="rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100/70 transition-colors p-3.5 sm:p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-200/80 text-amber-900 flex items-center justify-center shrink-0">
              <AlertCircle size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-amber-950 truncate">
                {kpis.toValidateCount} paiement{kpis.toValidateCount > 1 ? "s" : ""} à valider
              </p>
              <p className="text-xs font-semibold text-amber-800">
                {kpis.toValidateFcfa.toLocaleString("fr-FR")} FCFA en attente
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold shrink-0">
            Valider <ArrowRight size={13} />
          </span>
        </Link>
      )}

      {/* 4 CHIFFRES CLÉS (GRILLE 2×2 COMPACTE SUR MOBILE) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* 1. Encaissé net */}
        <Link
          href="/admin/paiements"
          className="rounded-2xl p-4 border border-[#c9a45e]/40 text-white shadow-sm flex flex-col justify-between hover:opacity-95 transition-opacity"
          style={{ backgroundColor: "#1c140e" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "#e8cf8a" }}>
              Encaissé
            </span>
            <Wallet size={15} style={{ color: "#f0d999" }} />
          </div>
          <p className="font-serif text-xl sm:text-2xl font-bold text-white mt-2">
            {kpis.validatedRevenueFcfa.toLocaleString("fr-FR")}{" "}
            <span className="text-[11px] font-sans font-semibold" style={{ color: "#d6c3a5" }}>F</span>
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] font-bold">
            <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: "rgba(29,161,242,0.2)", color: "#7cc8f8" }}>
              W {kpis.waveRevenueFcfa.toLocaleString("fr-FR")}
            </span>
            <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: "rgba(255,102,0,0.2)", color: "#ffb17a" }}>
              OM {kpis.omRevenueFcfa.toLocaleString("fr-FR")}
            </span>
          </div>
        </Link>

        {/* 2. À valider */}
        <Link
          href="/admin/paiements"
          className="bg-white rounded-2xl p-4 border border-gray-200/90 hover:border-[#b8924a]/60 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">À valider</span>
            <Clock size={15} className={kpis.toValidateCount > 0 ? "text-amber-600" : "text-gray-400"} />
          </div>
          <p className={`font-serif text-2xl sm:text-3xl font-bold mt-2 ${kpis.toValidateCount > 0 ? "text-amber-600" : "text-gray-950"}`}>
            {kpis.toValidateCount}
          </p>
          <p className="text-[11px] text-gray-500 mt-1 truncate">
            {kpis.pendingFcfa.toLocaleString("fr-FR")} F en attente
          </p>
        </Link>

        {/* 3. Clients */}
        <Link
          href="/admin/utilisateurs"
          className="bg-white rounded-2xl p-4 border border-gray-200/90 hover:border-[#b8924a]/60 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Clients</span>
            <Users size={15} className="text-[#8f6f33]" />
          </div>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 mt-2">{kpis.totalClients}</p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
            +{kpis.newClients7d} cette semaine
          </p>
        </Link>

        {/* 4. Événements */}
        <Link
          href="/admin/evenements"
          className="bg-white rounded-2xl p-4 border border-gray-200/90 hover:border-[#b8924a]/60 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Événements</span>
            <Calendar size={15} className="text-blue-600" />
          </div>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 mt-2">{kpis.totalEvents}</p>
          <p className="text-[11px] text-gray-500 mt-1">
            {kpis.validatedCount} validé{kpis.validatedCount > 1 ? "s" : ""}
          </p>
        </Link>
      </div>

      {/* 2 APERÇUS COURTS CÔTE À CÔTE (PUR RÉCAP, ZÉRO DOUBLON) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Derniers paiements */}
        <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <CreditCard size={15} className="text-[#8f6f33]" />
              Derniers paiements
            </h2>
            <Link href="/admin/paiements" className="text-xs font-bold text-[#8f6f33] hover:underline flex items-center gap-0.5">
              Tout voir <ArrowRight size={12} />
            </Link>
          </div>

          {latestOrders.length === 0 ? (
            <p className="p-6 text-center text-xs text-gray-400">Aucun paiement récent.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {latestOrders.map((o) => (
                <Link
                  key={o.id}
                  href="/admin/paiements"
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#faf7f2]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          o.status === "completed"
                            ? "bg-emerald-500"
                            : o.status === "to_validate"
                              ? "bg-amber-500"
                              : o.status === "failed"
                                ? "bg-red-500"
                                : "bg-gray-300"
                        }`}
                      />
                      <span className="font-mono text-[11px] font-bold text-gray-900">{o.invoiceRef}</span>
                      <span className="text-[11px] text-gray-400 truncate">· {o.clientName}</span>
                    </div>
                    <p className="text-xs text-gray-600 truncate mt-0.5">{o.modelName}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-gray-950">{o.amount.toLocaleString("fr-FR")} F</p>
                    <p className="text-[10px] font-semibold text-gray-400">{o.methodLabel}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Top modèles du site */}
        <div className="bg-white rounded-2xl border border-gray-200/90 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Palette size={15} className="text-[#8f6f33]" />
              Modèles populaires
            </h2>
            <Link href="/admin/modeles" className="text-xs font-bold text-[#8f6f33] hover:underline flex items-center gap-0.5">
              Gérer <ArrowRight size={12} />
            </Link>
          </div>

          {bestModels.length === 0 ? (
            <p className="p-6 text-center text-xs text-gray-400">Aucun modèle utilisé.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {bestModels.map((m) => (
                <div key={m.modelId} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {m.thumbnail ? (
                      <img
                        src={m.thumbnail}
                        alt={m.modelName}
                        className="w-8 h-10 rounded-lg object-cover border border-gray-200 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-10 rounded-lg bg-[#faf7f2] border border-[#eadfca] text-[#8f6f33] flex items-center justify-center shrink-0">
                        <Sparkles size={14} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-gray-900 truncate">{m.modelName}</p>
                      <p className="text-[11px] text-gray-400">
                        {m.eventsCount} événement{m.eventsCount > 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 shrink-0">
                    {m.validatedRevenueFcfa.toLocaleString("fr-FR")} F
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
