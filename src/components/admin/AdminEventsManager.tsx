"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  MapPin,
  Palette,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  User,
  X,
} from "lucide-react";
import EventClosureBlock from "@/components/admin/EventClosureBlock";

export interface AdminEventCardItem {
  id: string;
  name: string;
  type: string;
  date: string | null;
  endDate: string | null;
  endDateFormatted: string;
  closingDateShort: string;
  location: string;
  status: string;
  cycleState: "active" | "closing_soon" | "terminated";
  daysLeft: number;
  plan: "Gold" | "Premium";
  format: "Animée" | "Carte";
  modelName: string;
  modelThumbnail: string | null;
  amount: number;
  invoiceRef: string | null;
  paymentStatus: "completed" | "pending" | "failed" | "none";
  clientId: string | null;
  clientName: string;
  clientEmail: string;
  createdAt: string;
}

function normalize(v?: string | null): string {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export default function AdminEventsManager({ events }: { events: AdminEventCardItem[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [cycleFilter, setCycleFilter] = useState<"all" | "active" | "closing_soon" | "terminated">("all");
  const [modelFilter, setModelFilter] = useState("all");
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = () => {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 600);
  };

  const models = useMemo(() => {
    const s = new Set<string>();
    for (const e of events) {
      if (e.modelName) s.add(e.modelName);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, "fr"));
  }, [events]);

  const counts = useMemo(() => {
    const active = events.filter((e) => e.cycleState === "active").length;
    const closing = events.filter((e) => e.cycleState === "closing_soon").length;
    const terminated = events.filter((e) => e.cycleState === "terminated").length;
    return { total: events.length, active, closing, terminated };
  }, [events]);

  const visible = useMemo(() => {
    const q = normalize(search);
    return events.filter((e) => {
      if (cycleFilter !== "all" && e.cycleState !== cycleFilter) return false;
      if (modelFilter !== "all" && e.modelName !== modelFilter) return false;
      if (!q) return true;
      return [e.name, e.modelName, e.clientName, e.clientEmail, e.location, e.invoiceRef, e.type].some((f) =>
        normalize(f).includes(q),
      );
    });
  }, [events, search, cycleFilter, modelFilter]);

  const hasFilters = Boolean(search.trim() || cycleFilter !== "all" || modelFilter !== "all");

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-5 animate-in fade-in duration-300">
      {/* EN-TÊTE */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 flex items-center gap-2">
          <Calendar size={24} className="text-[#b8924a]" />
          Événements
        </h1>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          aria-label="Actualiser"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
        >
          <RefreshCw size={14} className={refreshing ? "animate-spin text-[#b8924a]" : ""} />
          <span className="hidden sm:inline">Actualiser</span>
        </button>
      </div>

      {/* 4 CHIFFRES COMPACTS (2×2) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Total</p>
          <p className="font-serif text-2xl font-bold text-gray-950 mt-0.5">{counts.total}</p>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200/80 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">Actifs</p>
          <p className="font-serif text-2xl font-bold text-blue-700 mt-0.5">{counts.active}</p>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200/80 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Clôture proche</p>
          <p className="font-serif text-2xl font-bold text-amber-600 mt-0.5">{counts.closing}</p>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200/80 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Terminés</p>
          <p className="font-serif text-2xl font-bold text-emerald-700 mt-0.5">{counts.terminated}</p>
        </div>
      </div>

      {/* BARRE DE RECHERCHE & FILTRES (ZÉRO CHEVAUCHEMENT) */}
      <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 flex-1">
            <Search size={15} className="text-gray-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom, client, modèle, N° facture..."
              className="w-full bg-transparent text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none"
            />
            {search && (
              <button type="button" onClick={() => setSearch("")} className="text-gray-400 hover:text-gray-700 cursor-pointer">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 sm:w-52 shrink-0">
            <Palette size={14} className="text-[#8f6f33] shrink-0" />
            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              aria-label="Filtrer par modèle"
              className="w-full bg-transparent text-xs font-bold text-gray-800 outline-none cursor-pointer"
            >
              <option value="all">Tous les modèles</option>
              {models.map((m) => (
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
                { id: "all", label: `Tous (${counts.total})` },
                { id: "active", label: `Actifs (${counts.active})` },
                { id: "closing_soon", label: `Clôture (${counts.closing})` },
                { id: "terminated", label: `Terminés (${counts.terminated})` },
              ] as const
            ).map((f) => {
              const active = cycleFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCycleFilter(f.id)}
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

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCycleFilter("all");
                setModelFilter("all");
              }}
              className="text-xs font-bold text-[#8f6f33] hover:underline cursor-pointer"
            >
              Effacer
            </button>
          )}
        </div>
      </div>

      {/* CARTES D'ÉVÉNEMENTS AÉRÉES (GRILLE PROPRE, JAMAIS COLLÉE) */}
      {visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-1.5">
          <Calendar size={30} className="mx-auto text-gray-300" />
          <p className="text-sm font-semibold text-gray-700">Aucun événement trouvé.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visible.map((e) => (
            <div
              key={e.id}
              className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[#b8924a]/60 transition-colors shadow-2xs"
            >
              {/* Haut de carte : miniature + titre + statut */}
              <div className="flex items-start gap-3.5">
                {e.modelThumbnail ? (
                  <img
                    src={e.modelThumbnail}
                    alt={e.modelName}
                    className="w-12 h-16 rounded-xl object-cover border border-gray-200 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-16 rounded-xl bg-[#faf7f2] border border-[#eadfca] text-[#8f6f33] flex items-center justify-center shrink-0">
                    <Sparkles size={18} />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {e.cycleState === "terminated" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 size={10} /> Terminé
                      </span>
                    )}
                    {e.cycleState === "closing_soon" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        <Clock size={10} /> Clôture J-{e.daysLeft}
                      </span>
                    )}
                    {e.cycleState === "active" && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        Actif
                      </span>
                    )}

                    {e.invoiceRef && (
                      <span
                        style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                        className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold px-2 py-0.5 rounded"
                      >
                        <Receipt size={9} /> {e.invoiceRef}
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-base text-gray-950 leading-snug truncate">{e.name}</h3>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-[#7a5e2b] bg-[#faf7f2] border border-[#eadfca] px-2 py-0.5 rounded-md">
                      {e.modelName}
                    </span>
                    <span className="text-gray-400">·</span>
                    <span className="text-gray-600 font-medium">
                      {e.plan} ({e.format})
                    </span>
                  </div>
                </div>
              </div>

              {/* Infos organisateur / date / lieu bien espacées */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 border-t border-gray-100 text-xs text-gray-600">
                <div className="flex items-center gap-1.5 min-w-0">
                  <User size={13} className="text-gray-400 shrink-0" />
                  {e.clientId ? (
                    <Link href={`/admin/utilisateurs/${e.clientId}`} className="font-semibold text-gray-900 hover:text-[#8f6f33] truncate">
                      {e.clientName}
                    </Link>
                  ) : (
                    <span className="font-semibold text-gray-900 truncate">{e.clientName}</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 min-w-0">
                  <Calendar size={13} className="text-[#8f6f33] shrink-0" />
                  <span className="truncate">{e.endDateFormatted}</span>
                </div>

                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin size={13} className="text-gray-400 shrink-0" />
                  <span className="truncate">{e.location || "Lieu non défini"}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-serif font-bold text-sm text-gray-950">
                    {e.amount.toLocaleString("fr-FR")} F
                  </span>
                  {e.paymentStatus === "completed" && (
                    <span className="text-[10px] font-bold text-emerald-700">· Payé</span>
                  )}
                  {e.paymentStatus === "pending" && (
                    <span className="text-[10px] font-bold text-amber-700">· En attente</span>
                  )}
                </div>
              </div>

              {/* Pied de carte : Actions */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100">
                <EventClosureBlock
                  eventId={e.id}
                  eventName={e.name}
                  eventDate={e.date || undefined}
                  eventEndDate={e.endDate || undefined}
                  currentStatus={e.status || "active"}
                  compact={true}
                />
                <Link
                  href={`/admin/evenements/${e.id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#faf7f2] border border-[#eadfca] hover:bg-[#f2e8d5] text-[#7a5e2b] text-xs font-bold shrink-0"
                >
                  <Eye size={13} /> Ouvrir
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
