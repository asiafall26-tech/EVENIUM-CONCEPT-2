"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Loader2,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Smartphone,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  autoSyncPushSubscription,
  getExistingPushSubscription,
  isPushSupported,
  resetAndSubscribeToPush,
} from "@/lib/notifications/pushManager";
import { getNotificationSoundConfig, playNotificationSound } from "@/lib/notifications/soundManager";
import { createClient } from "@/utils/supabase/client";
import {
  approveAdminPaymentAction,
  emptyAdminPaymentTrashAction,
  getAdminPaymentsListAction,
  getDirectPaymentSettingsAdminAction,
  permanentlyDeleteAdminPaymentAction,
  rejectAdminPaymentAction,
  restoreAdminPaymentAction,
  saveDirectPaymentSettingsAdminAction,
  trashAdminPaymentAction,
  type AdminPaymentItem,
} from "@/app/actions/paymentActions";
import type { DirectPaymentSettings } from "@/lib/payments/directConfig";
import { PAYMENT_METHOD_LABEL } from "@/lib/payments/pricing";

const TRASH_REASONS = ["Test interne", "Doublon", "Erreur", "Annulé"] as const;

function normalizeSearch(v?: string | null): string {
  return String(v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function digitsOnly(v?: string | null): string {
  return String(v || "").replace(/\D/g, "");
}

function formatDate(iso: string) {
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

function waDigits(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 9 && /^(70|75|76|77|78)/.test(digits)) return `221${digits}`;
  return digits;
}

function matchesPeriod(iso: string, period: "all" | "today" | "7d" | "month"): boolean {
  if (period === "all") return true;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return true;
  const now = new Date();
  if (period === "today") {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  }
  if (period === "7d") {
    return now.getTime() - d.getTime() <= 7 * 24 * 60 * 60 * 1000;
  }
  if (period === "month") {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  return true;
}

function matchesSearchQuery(item: AdminPaymentItem, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const qDigits = digitsOnly(query);

  const textFields = [
    item.referenceCode,
    item.label,
    item.customer_name,
    item.customer_email,
    item.senderPhone,
    item.customer_phone,
    item.txRef,
    item.trashedReason,
    String(item.amount),
  ];

  if (textFields.some((f) => normalizeSearch(f).includes(q))) return true;

  if (qDigits.length >= 3) {
    const phoneFields = [item.senderPhone, item.customer_phone, item.txRef, item.referenceCode];
    if (phoneFields.some((f) => digitsOnly(f).includes(qDigits))) return true;
  }

  return false;
}

export default function AdminPaiementsPage() {
  const [tab, setTab] = useState<"paiements" | "corbeille" | "config">("paiements");
  const [filter, setFilter] = useState<"to_validate" | "completed" | "failed" | "all">("all");
  const didInitFilterRef = useRef(false);
  const [methodFilter, setMethodFilter] = useState<"all" | "wave" | "orange_money">("all");
  const [periodFilter, setPeriodFilter] = useState<"all" | "today" | "7d" | "month">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [trashSearchQuery, setTrashSearchQuery] = useState("");

  const [trashTarget, setTrashTarget] = useState<AdminPaymentItem | null>(null);
  const [trashReason, setTrashReason] = useState<string>("Test interne");

  const [items, setItems] = useState<AdminPaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [emptyingTrash, setEmptyingTrash] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const [settings, setSettings] = useState<DirectPaymentSettings>({
    enabled: true,
    holderName: "Evenium",
    waveNumber: "",
    waveLink: "",
    omNumber: "",
    whatsappNumber: "",
    waitMinutes: 5,
    instructions: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushActive, setPushActive] = useState(true);
  const [pushBusy, setPushBusy] = useState(false);
  const knownSubmittedIdsRef = useRef<Set<string> | null>(null);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (isPushSupported()) {
      setPushSupported(true);
      (async () => {
        let sub = await getExistingPushSubscription();
        if (!sub && typeof Notification !== "undefined" && Notification.permission === "granted") {
          const supabase = createClient();
          const { data } = await supabase.auth.getUser();
          if (data?.user?.id) {
            await autoSyncPushSubscription(data.user.id);
            sub = await getExistingPushSubscription();
          }
        }
        setPushActive(!!sub);
      })().catch(() => setPushActive(false));
    }
  }, []);

  const handleQuickEnablePush = async () => {
    setPushBusy(true);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      const res = await resetAndSubscribeToPush(data?.user?.id);
      if (res.success) {
        setPushActive(true);
        showToast(true, "Alertes activées sur ce téléphone.");
      } else {
        showToast(false, res.error || "Impossible d'activer les alertes.");
      }
    } finally {
      setPushBusy(false);
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [listRes, cfgRes] = await Promise.all([
      getAdminPaymentsListAction(),
      getDirectPaymentSettingsAdminAction(),
    ]);
    if (listRes.ok) {
      setItems(listRes.items);
      if (!didInitFilterRef.current) {
        didInitFilterRef.current = true;
        const hasPendingToValidate = listRes.items.some(
          (i) => !i.trashed && i.status === "pending" && Boolean(i.submittedAt),
        );
        setFilter(hasPendingToValidate ? "to_validate" : "all");
      }
    }
    if (cfgRes.ok) setSettings(cfgRes.settings);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll();
    const timer = setInterval(() => {
      getAdminPaymentsListAction()
        .then((r) => {
          if (!r.ok) return;
          const submittedNow = r.items.filter((i) => !i.trashed && i.status === "pending" && Boolean(i.submittedAt));
          if (knownSubmittedIdsRef.current) {
            const hasNew = submittedNow.some((i) => !knownSubmittedIdsRef.current!.has(i.id));
            if (hasNew) {
              const cur = getNotificationSoundConfig();
              if (cur.enabled && cur.volume > 0) {
                playNotificationSound(cur.paymentSound || cur.defaultSound, cur.volume);
              }
            }
          }
          knownSubmittedIdsRef.current = new Set(submittedNow.map((i) => i.id));
          setItems(r.items);
        })
        .catch(() => {});
    }, 20000);
    return () => clearInterval(timer);
  }, [loadAll]);

  const activeItems = useMemo(() => items.filter((i) => !i.trashed), [items]);
  const trashedItems = useMemo(() => items.filter((i) => i.trashed), [items]);

  const toValidate = useMemo(
    () => activeItems.filter((i) => i.status === "pending" && (i.flow === "direct" ? Boolean(i.submittedAt) : false)),
    [activeItems],
  );
  const allPending = useMemo(() => activeItems.filter((i) => i.status === "pending"), [activeItems]);
  const completed = useMemo(() => activeItems.filter((i) => i.status === "completed"), [activeItems]);
  const failed = useMemo(() => activeItems.filter((i) => i.status === "failed"), [activeItems]);

  const accounting = useMemo(() => {
    const sum = (arr: AdminPaymentItem[]) => arr.reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);
    const waveCompleted = completed.filter((i) => i.method === "wave");
    const omCompleted = completed.filter((i) => i.method === "orange_money");
    return {
      totalValidatedFcfa: sum(completed),
      validatedCount: completed.length,
      waveFcfa: sum(waveCompleted),
      waveCount: waveCompleted.length,
      omFcfa: sum(omCompleted),
      omCount: omCompleted.length,
      pendingFcfa: sum(allPending),
      trashedFcfa: sum(trashedItems),
    };
  }, [completed, allPending, trashedItems]);

  const statusFilteredItems = useMemo(() => {
    if (filter === "to_validate") return toValidate.length > 0 ? toValidate : allPending;
    if (filter === "completed") return completed;
    if (filter === "failed") return failed;
    return activeItems;
  }, [filter, toValidate, allPending, completed, failed, activeItems]);

  const visibleItems = useMemo(() => {
    return statusFilteredItems.filter((item) => {
      if (methodFilter !== "all" && item.method !== methodFilter) return false;
      if (!matchesPeriod(item.paid_at || item.submittedAt || item.created_at, periodFilter)) return false;
      if (!matchesSearchQuery(item, searchQuery)) return false;
      return true;
    });
  }, [statusFilteredItems, methodFilter, periodFilter, searchQuery]);

  const visibleTrashedItems = useMemo(
    () => trashedItems.filter((item) => matchesSearchQuery(item, trashSearchQuery)),
    [trashedItems, trashSearchQuery],
  );

  const filteredSummary = useMemo(() => {
    const totalFcfa = visibleItems.reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);
    const validatedFcfa = visibleItems
      .filter((i) => i.status === "completed")
      .reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);
    return { count: visibleItems.length, totalFcfa, validatedFcfa };
  }, [visibleItems]);

  const hasActiveFilters = Boolean(searchQuery.trim() || methodFilter !== "all" || periodFilter !== "all");
  const hasNumbers = Boolean(settings.waveNumber.trim() || settings.omNumber.trim() || settings.waveLink.trim());

  const handleApprove = async (item: AdminPaymentItem) => {
    if (!confirm(`Valider ${item.referenceCode} (${item.amount.toLocaleString("fr-FR")} F) ?`)) return;
    setBusyId(item.id);
    const res = await approveAdminPaymentAction(item.id);
    setBusyId(null);
    if (!res.ok) return showToast(false, res.error);
    showToast(true, `${item.referenceCode} validé.`);
    loadAll();
  };

  const handleReject = async (item: AdminPaymentItem) => {
    const reason = prompt("Motif du refus :", "Transfert non reçu");
    if (reason === null) return;
    setBusyId(item.id);
    const res = await rejectAdminPaymentAction(item.id, reason);
    setBusyId(null);
    if (!res.ok) return showToast(false, res.error);
    showToast(true, `${item.referenceCode} refusé.`);
    loadAll();
  };

  const handleConfirmTrash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trashTarget) return;
    setBusyId(trashTarget.id);
    const res = await trashAdminPaymentAction(trashTarget.id, trashReason);
    setBusyId(null);
    if (!res.ok) return showToast(false, res.error);
    const ref = trashTarget.referenceCode;
    setTrashTarget(null);
    setTrashReason("Test interne");
    showToast(true, `${ref} envoyé dans la corbeille.`);
    loadAll();
  };

  const handleRestore = async (item: AdminPaymentItem) => {
    setBusyId(item.id);
    const res = await restoreAdminPaymentAction(item.id);
    setBusyId(null);
    if (!res.ok) return showToast(false, res.error);
    showToast(true, `${item.referenceCode} restauré.`);
    loadAll();
  };

  const handlePermanentDelete = async (item: AdminPaymentItem) => {
    if (!confirm(`Supprimer définitivement ${item.referenceCode} ?`)) return;
    setBusyId(item.id);
    const res = await permanentlyDeleteAdminPaymentAction(item.id);
    setBusyId(null);
    if (!res.ok) return showToast(false, res.error);
    showToast(true, `${item.referenceCode} supprimé définitivement.`);
    loadAll();
  };

  const handleEmptyTrash = async () => {
    if (trashedItems.length === 0) return;
    if (!confirm(`Vider les ${trashedItems.length} élément(s) de la corbeille ?`)) return;
    setEmptyingTrash(true);
    const res = await emptyAdminPaymentTrashAction();
    setEmptyingTrash(false);
    if (!res.ok) return showToast(false, res.error);
    showToast(true, "Corbeille vidée.");
    loadAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    const res = await saveDirectPaymentSettingsAdminAction(settings);
    setSavingSettings(false);
    if (!res.ok) return showToast(false, res.error);
    setSettings(res.settings);
    showToast(true, "Numéros enregistrés.");
  };

  const handleExportCsv = () => {
    if (visibleItems.length === 0) return showToast(false, "Rien à exporter.");
    const statusLabel = (s: AdminPaymentItem["status"]) =>
      s === "completed" ? "Validé" : s === "failed" ? "Refusé" : "En attente";
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = ["Date", "Facture", "Statut", "Compte", "Numéro", "Client", "Modèle", "Montant FCFA"];
    const lines = [
      headers.map(esc).join(";"),
      ...visibleItems.map((item) =>
        [
          formatDate(item.submittedAt || item.created_at),
          item.referenceCode,
          statusLabel(item.status),
          PAYMENT_METHOD_LABEL[item.method] || item.method,
          item.senderPhone || item.customer_phone || "",
          item.customer_name || "",
          item.label,
          item.amount,
        ]
          .map(esc)
          .join(";"),
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evenium-compta-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(true, `CSV exporté (${visibleItems.length}).`);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-5 animate-in fade-in duration-300">
      {/* EN-TÊTE COURT */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 flex items-center gap-2">
          <CreditCard className="text-[#b8924a]" size={24} />
          Paiements
        </h1>

        <div className="flex items-center gap-1.5">
          <Link
            href="/admin/settings?tab=notifications"
            title="Sonnerie et notifications"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700"
          >
            <BellRing size={14} className="text-[#8f6f33]" />
            <span className="hidden sm:inline">Alertes</span>
          </Link>
          {tab === "paiements" && (
            <button
              type="button"
              onClick={handleExportCsv}
              title="Exporter CSV"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
            >
              <Download size={14} className="text-[#8f6f33]" />
              <span className="hidden sm:inline">CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            aria-label="Actualiser"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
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

      {/* BANDEAU FIN SI ALERTES NON ACTIVES SUR CE TÉLÉPHONE (PAS DE DOUBLON SONNERIE) */}
      {pushSupported && !pushActive && (
        <div className="rounded-xl border border-[#eadfca] bg-[#faf7f2] px-3.5 py-2.5 flex items-center justify-between gap-3">
          <p className="text-xs font-semibold text-gray-800 flex items-center gap-2">
            <BellRing size={14} className="text-[#8f6f33] shrink-0" />
            Alertes paiement inactives sur ce téléphone
          </p>
          <button
            type="button"
            disabled={pushBusy}
            onClick={handleQuickEnablePush}
            style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
            className="px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 disabled:opacity-50 cursor-pointer"
          >
            {pushBusy ? "…" : "Activer"}
          </button>
        </div>
      )}

      {/* ALERTE NUMÉROS MANQUANTS */}
      {!loading && !hasNumbers && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs font-bold text-amber-950 flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-600 shrink-0" />
            Numéros Wave / OM non configurés
          </p>
          <button
            type="button"
            onClick={() => setTab("config")}
            className="px-3 py-1.5 rounded-lg bg-black text-[#f0d999] text-xs font-bold shrink-0 cursor-pointer"
          >
            Configurer
          </button>
        </div>
      )}

      {/* COMPTABILITÉ 2×2 COMPACTE (HORS CORBEILLE) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#c9a45e]/40 p-3.5 sm:p-4 text-white" style={{ backgroundColor: "#1c140e" }}>
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "#e8cf8a" }}>Encaissé</p>
          <p className="font-serif text-xl sm:text-2xl font-bold mt-1 text-white">
            {accounting.totalValidatedFcfa.toLocaleString("fr-FR")}{" "}
            <span className="text-[11px] font-sans" style={{ color: "#d6c3a5" }}>F</span>
          </p>
          <p className="text-[11px] mt-1" style={{ color: "#bfb2a0" }}>{accounting.validatedCount} validé{accounting.validatedCount > 1 ? "s" : ""}</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#1DA1F2]/30 p-3.5 sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#0b6ea9]">Wave</p>
            <span className="text-[10px] font-bold text-[#0b6ea9] bg-[#E8F5FD] px-1.5 py-0.5 rounded">{accounting.waveCount}</span>
          </div>
          <p className="font-serif text-xl sm:text-2xl font-bold text-gray-950 mt-1">
            {accounting.waveFcfa.toLocaleString("fr-FR")} <span className="text-[11px] font-sans text-gray-400">F</span>
          </p>
          <p className="text-[10px] text-gray-400 font-mono mt-1 truncate">{settings.waveNumber || "—"}</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#FF6600]/30 p-3.5 sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#c74f00]">Orange Money</p>
            <span className="text-[10px] font-bold text-[#c74f00] bg-[#FFF2E8] px-1.5 py-0.5 rounded">{accounting.omCount}</span>
          </div>
          <p className="font-serif text-xl sm:text-2xl font-bold text-gray-950 mt-1">
            {accounting.omFcfa.toLocaleString("fr-FR")} <span className="text-[11px] font-sans text-gray-400">F</span>
          </p>
          <p className="text-[10px] text-gray-400 font-mono mt-1 truncate">{settings.omNumber || "—"}</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5 sm:p-4">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">En attente</p>
            {toValidate.length > 0 && (
              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">{toValidate.length}</span>
            )}
          </div>
          <p className={`font-serif text-xl sm:text-2xl font-bold mt-1 ${toValidate.length > 0 ? "text-amber-600" : "text-gray-900"}`}>
            {accounting.pendingFcfa.toLocaleString("fr-FR")} <span className="text-[11px] font-sans text-gray-400">F</span>
          </p>
          <p className="text-[10px] text-gray-400 mt-1">{allPending.length} en cours</p>
        </div>
      </div>

      {/* 3 ONGLETS COURTS (1 LIGNE SUR MOBILE) */}
      <div className="grid grid-cols-3 sm:inline-flex p-1 rounded-2xl bg-gray-100 border border-gray-200/80 gap-1">
        <button
          type="button"
          onClick={() => setTab("paiements")}
          className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            tab === "paiements" ? "bg-white text-black shadow-xs" : "text-gray-600 hover:text-black"
          }`}
        >
          <Clock size={14} />
          Actifs
          {toValidate.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-bold">{toValidate.length}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("corbeille")}
          className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            tab === "corbeille" ? "bg-white text-black shadow-xs" : "text-gray-600 hover:text-black"
          }`}
        >
          <Trash2 size={14} />
          Corbeille
          {trashedItems.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-gray-800 text-white text-[10px] font-bold">{trashedItems.length}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("config")}
          className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            tab === "config" ? "bg-white text-black shadow-xs" : "text-gray-600 hover:text-black"
          }`}
        >
          <Settings2 size={14} />
          Numéros
        </button>
      </div>

      {/* ONGLET 1 : PAIEMENTS ACTIFS */}
      {tab === "paiements" && (
        <div className="space-y-3.5">
          {/* Recherche + Filtres compacts */}
          <div className="bg-white rounded-2xl border border-gray-200/90 p-3 space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="N° facture (EV-...), tél, client..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40 outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Effacer"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
                <div className="flex items-center px-3 py-2 rounded-xl bg-gray-50 border border-gray-200">
                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value as "all" | "wave" | "orange_money")}
                    aria-label="Compte"
                    className="w-full bg-transparent text-xs font-bold text-gray-800 outline-none cursor-pointer"
                  >
                    <option value="all">Wave &amp; OM</option>
                    <option value="wave">Wave</option>
                    <option value="orange_money">Orange Money</option>
                  </select>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200">
                  <Calendar size={13} className="text-gray-400 shrink-0" />
                  <select
                    value={periodFilter}
                    onChange={(e) => setPeriodFilter(e.target.value as "all" | "today" | "7d" | "month")}
                    aria-label="Période"
                    className="w-full bg-transparent text-xs font-bold text-gray-800 outline-none cursor-pointer"
                  >
                    <option value="all">Dates</option>
                    <option value="today">Aujourd&apos;hui</option>
                    <option value="7d">7 jours</option>
                    <option value="month">Ce mois</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "to_validate", label: `À valider (${toValidate.length || allPending.length})` },
                    { id: "completed", label: `Validés (${completed.length})` },
                    { id: "failed", label: `Refusés (${failed.length})` },
                    { id: "all", label: `Tous (${activeItems.length})` },
                  ] as const
                ).map((f) => {
                  const active = filter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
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
                    setSearchQuery("");
                    setMethodFilter("all");
                    setPeriodFilter("all");
                  }}
                  className="text-xs font-bold text-[#8f6f33] hover:underline cursor-pointer"
                >
                  Effacer
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs text-gray-600">
                <span>{filteredSummary.count} résultat{filteredSummary.count > 1 ? "s" : ""}</span>
                <span className="font-bold text-gray-900">
                  {filteredSummary.totalFcfa.toLocaleString("fr-FR")} F
                  {filteredSummary.validatedFcfa > 0 ? ` (${filteredSummary.validatedFcfa.toLocaleString("fr-FR")} F validés)` : ""}
                </span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center">
              <Loader2 className="w-7 h-7 mx-auto text-[#b8924a] animate-spin" />
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-1.5">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500/60" />
              <p className="text-sm font-semibold text-gray-700">Aucun paiement.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleItems.map((item) => {
                const isWave = item.method === "wave";
                const isOm = item.method === "orange_money";
                const isSubmitted = item.status === "pending" && Boolean(item.submittedAt);
                const clientWa = waDigits(item.senderPhone || item.customer_phone);

                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl border p-3.5 sm:p-4 space-y-2.5 ${
                      isSubmitted ? "border-amber-300 ring-1 ring-amber-200" : "border-gray-200/90"
                    }`}
                  >
                    {/* Ligne 1 : Badges + Montant */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          style={{ backgroundColor: "#1c140e", color: "#f0d999" }}
                          className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded"
                        >
                          {item.referenceCode}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isWave ? "bg-[#E8F5FD] text-[#0b6ea9]" : isOm ? "bg-[#FFF2E8] text-[#c74f00]" : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {PAYMENT_METHOD_LABEL[item.method] || item.method}
                        </span>
                        {item.status === "completed" && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Validé
                          </span>
                        )}
                        {item.status === "failed" && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                            Refusé
                          </span>
                        )}
                        {isSubmitted && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                            À valider
                          </span>
                        )}
                        <span className="text-[11px] text-gray-400">{formatDate(item.submittedAt || item.created_at)}</span>
                      </div>

                      <p className="font-serif text-lg sm:text-xl font-bold text-gray-950 shrink-0">
                        {item.amount.toLocaleString("fr-FR")} <span className="text-[11px] font-sans text-gray-400">F</span>
                      </p>
                    </div>

                    {/* Ligne 2 : Libellé + Client / Numéro */}
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-gray-900 truncate">{item.label}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
                        {item.customer_name && <span className="font-semibold text-gray-800">{item.customer_name}</span>}
                        {item.senderPhone && (
                          <span className="font-mono font-bold text-gray-900 bg-gray-100 px-2 py-0.5 rounded">
                            {item.senderPhone}
                          </span>
                        )}
                        {item.txRef && <span className="font-mono text-gray-500">Réf: {item.txRef}</span>}
                        {item.failure_reason && <span className="text-red-600">{item.failure_reason}</span>}
                      </div>
                    </div>

                    {/* Ligne 3 : Actions compactes */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                      <div className="flex items-center gap-1.5">
                        {item.status === "pending" && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleApprove(item)}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              {busyId === item.id ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                              Valider
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleReject(item)}
                              className="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                              Refuser
                            </button>
                          </>
                        )}
                        {clientWa && (
                          <a
                            href={`https://wa.me/${clientWa}?text=${encodeURIComponent(
                              item.status === "completed"
                                ? `Bonjour ${item.customer_name || ""} ✨ Votre paiement Evenium (${item.referenceCode}) est validé !`
                                : `Bonjour ${item.customer_name || ""}, nous vérifions votre paiement Evenium (${item.referenceCode}).`,
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold"
                          >
                            <MessageCircle size={13} />
                            WhatsApp
                          </a>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => {
                          setTrashTarget(item);
                          setTrashReason("Test interne");
                        }}
                        title="Mettre à la corbeille"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-gray-200 text-gray-500 hover:text-red-600 hover:bg-red-50 hover:border-red-200 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 size={13} />
                        Supprimer
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ONGLET 2 : CORBEILLE */}
      {tab === "corbeille" && (
        <div className="space-y-3.5">
          <div className="rounded-2xl border border-gray-200 bg-[#faf7f2] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-gray-900">
                Corbeille ({trashedItems.length}) · Exclu de la compta
              </p>
              {trashedItems.length > 0 && (
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Écarté : <span className="line-through font-semibold">{accounting.trashedFcfa.toLocaleString("fr-FR")} F</span>
                </p>
              )}
            </div>

            {trashedItems.length > 0 && (
              <button
                type="button"
                disabled={emptyingTrash}
                onClick={handleEmptyTrash}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 disabled:opacity-50 cursor-pointer"
              >
                {emptyingTrash ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                Vider
              </button>
            )}
          </div>

          {trashedItems.length > 0 && (
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={trashSearchQuery}
                onChange={(e) => setTrashSearchQuery(e.target.value)}
                placeholder="Rechercher dans la corbeille..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm outline-none"
              />
              {trashSearchQuery && (
                <button
                  type="button"
                  onClick={() => setTrashSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {visibleTrashedItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
              <Trash2 className="w-8 h-8 mx-auto text-gray-300 mb-1.5" />
              <p className="text-sm font-semibold text-gray-600">Corbeille vide.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleTrashedItems.map((item) => (
                <div key={item.id} className="bg-white rounded-2xl border border-dashed border-gray-300 p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-gray-800 text-white">
                        {item.referenceCode}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                        {item.trashedReason || "Supprimé"}
                      </span>
                      {item.trashedAt && (
                        <span className="text-[11px] text-gray-400">{formatDate(item.trashedAt)}</span>
                      )}
                    </div>
                    <p className="font-serif text-base font-bold text-gray-400 line-through shrink-0">
                      {item.amount.toLocaleString("fr-FR")} F
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-gray-700 truncate">
                    {item.label}
                    {item.customer_name ? ` · ${item.customer_name}` : ""}
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleRestore(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw size={12} /> Restaurer
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handlePermanentDelete(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold cursor-pointer"
                    >
                      <Trash2 size={12} /> Effacer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ONGLET 3 : NUMÉROS WAVE & OM */}
      {tab === "config" && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-6 space-y-4 max-w-xl">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <h2 className="font-serif text-lg font-bold text-gray-950">Comptes de réception</h2>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                className="w-4 h-4 accent-[#b8924a]"
              />
              <span className="text-xs font-bold text-gray-800">Actif</span>
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Nom bénéficiaire</label>
              <input
                type="text"
                value={settings.holderName}
                onChange={(e) => setSettings((s) => ({ ...s, holderName: e.target.value }))}
                placeholder="Evenium"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl border border-[#1DA1F2]/30 bg-[#f5fbff] space-y-1.5">
                <label className="text-xs font-bold text-[#0b6ea9] flex items-center gap-1.5">
                  <Smartphone size={13} /> Wave
                </label>
                <input
                  type="tel"
                  value={settings.waveNumber}
                  onChange={(e) => setSettings((s) => ({ ...s, waveNumber: e.target.value }))}
                  placeholder="+221 77 123 45 67"
                  className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono outline-none"
                />
              </div>

              <div className="p-3.5 rounded-xl border border-[#FF6600]/30 bg-[#fff9f5] space-y-1.5">
                <label className="text-xs font-bold text-[#c74f00] flex items-center gap-1.5">
                  <Smartphone size={13} /> Orange Money
                </label>
                <input
                  type="tel"
                  value={settings.omNumber}
                  onChange={(e) => setSettings((s) => ({ ...s, omNumber: e.target.value }))}
                  placeholder="+221 77 123 45 67"
                  className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Délai affiché (min)</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={settings.waitMinutes}
                  onChange={(e) => setSettings((s) => ({ ...s, waitMinutes: Math.max(1, Number(e.target.value) || 5) }))}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm font-mono outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">WhatsApp support</label>
                <input
                  type="tel"
                  value={settings.whatsappNumber}
                  onChange={(e) => setSettings((s) => ({ ...s, whatsappNumber: e.target.value }))}
                  placeholder="+221 77 123 45 67"
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm font-mono outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-black hover:bg-neutral-800 text-[#f0d999] text-sm font-bold disabled:opacity-60 cursor-pointer"
          >
            {savingSettings ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            Enregistrer
          </button>
        </form>
      )}

      {/* MODALE MISE EN CORBEILLE */}
      {trashTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTrashTarget(null)}
        >
          <form
            onSubmit={handleConfirmTrash}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-lg font-bold text-gray-950">Mettre à la corbeille</h3>
                <p className="text-xs text-gray-500">
                  <strong className="font-mono text-gray-800">{trashTarget.referenceCode}</strong> · {trashTarget.amount.toLocaleString("fr-FR")} F
                </p>
              </div>
              <button type="button" onClick={() => setTrashTarget(null)} className="p-1 text-gray-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {TRASH_REASONS.map((r) => {
                  const active = trashReason === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTrashReason(r)}
                      style={active ? { backgroundColor: "#1c140e", color: "#f0d999", borderColor: "#1c140e" } : undefined}
                      className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                        active ? "" : "bg-gray-50 text-gray-700 border-gray-200"
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={trashReason}
                onChange={(e) => setTrashReason(e.target.value)}
                placeholder="Motif..."
                className="w-full px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setTrashTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busyId === trashTarget.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                <Trash2 size={13} /> Confirmer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
