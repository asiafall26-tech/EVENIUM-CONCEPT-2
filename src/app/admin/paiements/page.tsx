"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  Smartphone,
  Trash2,
  Volume2,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import {
  autoSyncPushSubscription,
  getExistingPushSubscription,
  isPushSupported,
  resetAndSubscribeToPush,
} from "@/lib/notifications/pushManager";
import {
  DEFAULT_SOUND_CONFIG,
  SOUND_OPTIONS,
  getNotificationSoundConfig,
  playNotificationSound,
  saveNotificationSoundConfig,
  type NotificationSoundConfig,
} from "@/lib/notifications/soundManager";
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

const TRASH_REASONS = ["Test interne", "Doublon", "Erreur de saisie", "Commande annulée"] as const;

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
  const [filter, setFilter] = useState<"to_validate" | "pending" | "completed" | "failed" | "all">("to_validate");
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
  const [pushActive, setPushActive] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [soundCfg, setSoundCfg] = useState<NotificationSoundConfig>(DEFAULT_SOUND_CONFIG);
  const knownSubmittedIdsRef = useRef<Set<string> | null>(null);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    setSoundCfg(getNotificationSoundConfig());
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
      })().catch(() => {});
    }
  }, []);

  const updateSoundCfg = (patch: Partial<NotificationSoundConfig>) => {
    const next = { ...soundCfg, ...patch };
    setSoundCfg(next);
    saveNotificationSoundConfig(next);
  };

  const handleEnablePush = async () => {
    setPushBusy(true);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      const res = await resetAndSubscribeToPush(data?.user?.id);
      if (res.success) {
        setPushActive(true);
        showToast(true, "Alertes téléphone réinitialisées et activées ! Cliquez sur « Tester une alerte » pour vérifier.");
      } else {
        showToast(false, res.error || "Impossible d'activer les notifications sur cet appareil.");
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    showToast(true, "Verrouillez votre écran maintenant ! L'alerte arrive dans 5 secondes…");
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      const res = await fetch("/api/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: data?.user?.id,
          delayMs: 5000,
          url: "/admin/paiements",
          title: "Evenium • Nouveau paiement Wave · 10 000 FCFA",
          message: "Test en veille réussi ! Vous recevrez vos alertes sur l'écran verrouillé.",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.needsResubscribe) setPushActive(false);
        throw new Error(json.error || "Échec du test.");
      }
      showToast(true, json.message || "Notification de test délivrée avec succès !");
    } catch (e: unknown) {
      showToast(false, e instanceof Error ? e.message : "Échec du test.");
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
    if (listRes.ok) setItems(listRes.items);
    if (cfgRes.ok) setSettings(cfgRes.settings);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll();
    const timer = setInterval(() => {
      getAdminPaymentsListAction().then((r) => {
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
      }).catch(() => {});
    }, 20000);
    return () => clearInterval(timer);
  }, [loadAll]);

  // Séparation stricte : Comptabilité active vs Corbeille (tests / doublons)
  const activeItems = useMemo(() => items.filter((i) => !i.trashed), [items]);
  const trashedItems = useMemo(() => items.filter((i) => i.trashed), [items]);

  const toValidate = useMemo(
    () => activeItems.filter((i) => i.status === "pending" && (i.flow === "direct" ? Boolean(i.submittedAt) : false)),
    [activeItems],
  );
  const allPending = useMemo(() => activeItems.filter((i) => i.status === "pending"), [activeItems]);
  const completed = useMemo(() => activeItems.filter((i) => i.status === "completed"), [activeItems]);
  const failed = useMemo(() => activeItems.filter((i) => i.status === "failed"), [activeItems]);

  // Comptabilité & rapprochement de comptes (toujours hors corbeille)
  const accounting = useMemo(() => {
    const waveCompleted = completed.filter((i) => i.method === "wave");
    const omCompleted = completed.filter((i) => i.method === "orange_money");
    const otherCompleted = completed.filter((i) => i.method !== "wave" && i.method !== "orange_money");

    const sum = (arr: AdminPaymentItem[]) => arr.reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);

    return {
      totalValidatedFcfa: sum(completed),
      validatedCount: completed.length,
      waveFcfa: sum(waveCompleted),
      waveCount: waveCompleted.length,
      omFcfa: sum(omCompleted),
      omCount: omCompleted.length,
      otherFcfa: sum(otherCompleted),
      otherCount: otherCompleted.length,
      pendingFcfa: sum(allPending),
      toValidateFcfa: sum(toValidate),
      trashedFcfa: sum(trashedItems),
    };
  }, [completed, allPending, toValidate, trashedItems]);

  const statusFilteredItems = useMemo(() => {
    if (filter === "to_validate") return toValidate.length > 0 ? toValidate : allPending;
    if (filter === "pending") return allPending;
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

  const visibleTrashedItems = useMemo(() => {
    return trashedItems.filter((item) => matchesSearchQuery(item, trashSearchQuery));
  }, [trashedItems, trashSearchQuery]);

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
    if (!confirm(`Valider le paiement de ${item.amount.toLocaleString("fr-FR")} FCFA (${item.referenceCode}) et activer immédiatement « ${item.label} » ?`)) {
      return;
    }
    setBusyId(item.id);
    const res = await approveAdminPaymentAction(item.id);
    setBusyId(null);
    if (!res.ok) {
      showToast(false, res.error);
      return;
    }
    showToast(true, `Paiement ${item.referenceCode} validé : accès client activé et comptabilité actualisée !`);
    loadAll();
  };

  const handleReject = async (item: AdminPaymentItem) => {
    const reason = prompt("Motif du refus (visible par le client) :", "Transfert non reçu sur notre compte");
    if (reason === null) return;
    setBusyId(item.id);
    const res = await rejectAdminPaymentAction(item.id, reason);
    setBusyId(null);
    if (!res.ok) {
      showToast(false, res.error);
      return;
    }
    showToast(true, `Paiement ${item.referenceCode} marqué comme refusé.`);
    loadAll();
  };

  const handleConfirmTrash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trashTarget) return;
    setBusyId(trashTarget.id);
    const res = await trashAdminPaymentAction(trashTarget.id, trashReason);
    setBusyId(null);
    if (!res.ok) {
      showToast(false, res.error);
      return;
    }
    const ref = trashTarget.referenceCode;
    setTrashTarget(null);
    setTrashReason("Test interne");
    showToast(true, `Facture ${ref} déplacée dans la corbeille et retirée de la comptabilité.`);
    loadAll();
  };

  const handleRestore = async (item: AdminPaymentItem) => {
    setBusyId(item.id);
    const res = await restoreAdminPaymentAction(item.id);
    setBusyId(null);
    if (!res.ok) {
      showToast(false, res.error);
      return;
    }
    showToast(true, `Facture ${item.referenceCode} restaurée dans les paiements actifs.`);
    loadAll();
  };

  const handlePermanentDelete = async (item: AdminPaymentItem) => {
    if (
      !confirm(
        `Supprimer définitivement la facture ${item.referenceCode} (${item.amount.toLocaleString("fr-FR")} FCFA) ? Cette action est irréversible.`,
      )
    ) {
      return;
    }
    setBusyId(item.id);
    const res = await permanentlyDeleteAdminPaymentAction(item.id);
    setBusyId(null);
    if (!res.ok) {
      showToast(false, res.error);
      return;
    }
    showToast(true, `Facture ${item.referenceCode} supprimée définitivement.`);
    loadAll();
  };

  const handleEmptyTrash = async () => {
    if (trashedItems.length === 0) return;
    if (
      !confirm(
        `Vider définitivement les ${trashedItems.length} élément(s) de la corbeille ? Cette action est irréversible.`,
      )
    ) {
      return;
    }
    setEmptyingTrash(true);
    const res = await emptyAdminPaymentTrashAction();
    setEmptyingTrash(false);
    if (!res.ok) {
      showToast(false, res.error);
      return;
    }
    showToast(true, `Corbeille vidée (${res.deletedCount} élément(s) supprimé(s)).`);
    loadAll();
  };

  const handleExportCsv = () => {
    const rowsToExport = visibleItems;
    if (rowsToExport.length === 0) {
      showToast(false, "Aucun paiement à exporter pour les filtres actuels.");
      return;
    }
    const statusLabel = (s: AdminPaymentItem["status"]) =>
      s === "completed" ? "Validé" : s === "failed" ? "Refusé" : "En attente";
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    const headers = [
      "Date",
      "N° Facture",
      "Statut",
      "Compte",
      "N° Validation",
      "Client",
      "Email",
      "Libellé / Modèle",
      "Montant (FCFA)",
      "Date validation",
    ];

    const lines = [
      headers.map(esc).join(";"),
      ...rowsToExport.map((item) =>
        [
          formatDate(item.submittedAt || item.created_at),
          item.referenceCode,
          statusLabel(item.status),
          PAYMENT_METHOD_LABEL[item.method] || item.method,
          item.senderPhone || item.customer_phone || "",
          item.customer_name || "",
          item.customer_email || "",
          item.label,
          item.amount,
          item.paid_at ? formatDate(item.paid_at) : "",
        ]
          .map(esc)
          .join(";"),
      ),
    ];

    const csv = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evenium-comptabilite-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(true, `Export comptable téléchargé (${rowsToExport.length} ligne(s)).`);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    const res = await saveDirectPaymentSettingsAdminAction(settings);
    setSavingSettings(false);
    if (!res.ok) {
      showToast(false, res.error);
      return;
    }
    setSettings(res.settings);
    showToast(true, "Vos numéros Wave & Orange Money sont enregistrés et actifs immédiatement !");
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6 animate-in fade-in duration-300">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-gray-950 flex items-center gap-2.5">
            <CreditCard className="text-[#b8924a]" size={26} />
            Paiements Wave &amp; Orange Money
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Validez en 1 clic les transferts reçus sur vos numéros pour activer instantanément les invitations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Actualiser
          </button>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-sm font-medium flex items-center gap-2 ${
            toast.ok ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {toast.ok ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Alerte si aucun numéro configuré */}
      {!loading && !hasNumbers && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={20} />
            <div>
              <p className="text-sm font-bold text-amber-950">Renseignez vos numéros Wave &amp; Orange Money</p>
              <p className="text-xs text-amber-800 mt-0.5">
                Ajoutez au moins un numéro pour que vos clients puissent payer directement sur le site dès maintenant.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab("config")}
            className="px-4 py-2.5 rounded-xl bg-black text-[#f0d999] text-xs font-bold shrink-0 cursor-pointer"
          >
            Configurer mes numéros →
          </button>
        </div>
      )}

      {/* Barre d'activation des alertes sur l'écran d'accueil du téléphone */}
      <div className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${pushActive ? "bg-emerald-50/70 border-emerald-200" : "bg-[#faf7f2] border-[#eadfca]"}`}>
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${pushActive ? "bg-emerald-100 text-emerald-700" : "bg-[#241b13] text-[#f0d999]"}`}>
            <BellRing size={19} />
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900">
              {pushActive ? "Alertes paiements actives sur cet appareil" : "Recevoir les alertes de paiement sur votre écran d'accueil"}
            </p>
            <p className="text-xs text-gray-600 mt-0.5">
              {pushSupported
                ? pushActive
                  ? "Dès qu'un client clique sur « J'ai payé », une notification s'affiche sur votre téléphone."
                  : "Activez en 1 clic pour être alerté immédiatement même application fermée."
                : "Sur iPhone : ouvrez cette page dans Safari → Partager → « Sur l'écran d'accueil », puis ouvrez l'icône Evenium."}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-600">
                <Volume2 size={13} className="text-[#8f6f33]" /> Sonnerie :
              </span>
              <select
                value={soundCfg.paymentSound}
                onChange={(e) => {
                  updateSoundCfg({ paymentSound: e.target.value, enabled: true });
                  playNotificationSound(e.target.value, soundCfg.volume || 75);
                }}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/40"
              >
                {SOUND_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => playNotificationSound(soundCfg.paymentSound, soundCfg.volume || 75)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-[11px] font-bold text-gray-700 cursor-pointer"
                title="Écouter la sonnerie"
              >
                <Play size={11} /> Écouter
              </button>
              <button
                type="button"
                onClick={() => updateSoundCfg({ pushSilent: !soundCfg.pushSilent })}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  soundCfg.pushSilent
                    ? "bg-gray-100 border-gray-200 text-gray-600"
                    : "bg-emerald-50 border-emerald-200 text-emerald-800"
                }`}
              >
                {soundCfg.pushSilent ? "🔇 Barre d'accueil muette" : "🔔 Son barre d'accueil actif"}
              </button>
            </div>
          </div>
        </div>
        {pushSupported && (
          <div className="flex items-center gap-2 shrink-0">
            {!pushActive ? (
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleEnablePush}
                className="px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-[#f0d999] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {pushBusy ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} />}
                Activer sur ce téléphone
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleTestPush}
                  className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {pushBusy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  Tester en veille (5s)
                </button>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleEnablePush}
                  className="px-3 py-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-gray-600 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  title="Supprimer les anciens réglages et réactiver à neuf"
                >
                  Réinitialiser
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* COMPTABILITÉ & RAPPROCHEMENT DE COMPTES (toujours hors corbeille) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet size={16} className="text-[#8f6f33]" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-700">
              Comptabilité &amp; Rapprochement des comptes
            </h2>
            <span className="text-[11px] font-medium text-gray-400">
              (hors corbeille · mis à jour en temps réel)
            </span>
          </div>
          {trashedItems.length > 0 && (
            <button
              type="button"
              onClick={() => setTab("corbeille")}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 hover:text-gray-900 cursor-pointer"
            >
              <Trash2 size={12} />
              {trashedItems.length} test(s)/supprimé(s) exclu(s) dans la corbeille
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 1. Encaissé Net Validé */}
          <div className="rounded-2xl border border-[#c9a45e]/40 p-4 text-white shadow-sm" style={{ backgroundColor: "#1c140e" }}>
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "#e8cf8a" }}>
              Encaissé net validé
            </p>
            <p className="font-serif text-2xl font-bold mt-1 text-white">
              {accounting.totalValidatedFcfa.toLocaleString("fr-FR")}{" "}
              <span className="text-xs font-sans font-semibold" style={{ color: "#d6c3a5" }}>FCFA</span>
            </p>
            <p className="text-[11px] mt-1.5" style={{ color: "#bfb2a0" }}>
              {accounting.validatedCount} facture{accounting.validatedCount > 1 ? "s" : ""} validée{accounting.validatedCount > 1 ? "s" : ""}
            </p>
          </div>

          {/* 2. Rapprochement Wave */}
          <div className="bg-white rounded-2xl border border-[#1DA1F2]/30 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0b6ea9]">Compte Wave</p>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E8F5FD] text-[#0b6ea9]">
                {accounting.waveCount} reçu{accounting.waveCount > 1 ? "s" : ""}
              </span>
            </div>
            <p className="font-serif text-2xl font-bold text-gray-950 mt-1">
              {accounting.waveFcfa.toLocaleString("fr-FR")}{" "}
              <span className="text-xs font-sans font-semibold text-gray-400">FCFA</span>
            </p>
            <p className="text-[11px] text-gray-500 font-mono mt-1.5 truncate">
              {settings.waveNumber || "Numéro non configuré"}
            </p>
          </div>

          {/* 3. Rapprochement Orange Money */}
          <div className="bg-white rounded-2xl border border-[#FF6600]/30 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#c74f00]">Compte Orange Money</p>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF2E8] text-[#c74f00]">
                {accounting.omCount} reçu{accounting.omCount > 1 ? "s" : ""}
              </span>
            </div>
            <p className="font-serif text-2xl font-bold text-gray-950 mt-1">
              {accounting.omFcfa.toLocaleString("fr-FR")}{" "}
              <span className="text-xs font-sans font-semibold text-gray-400">FCFA</span>
            </p>
            <p className="text-[11px] text-gray-500 font-mono mt-1.5 truncate">
              {settings.omNumber || "Numéro non configuré"}
            </p>
          </div>

          {/* 4. En attente / À valider */}
          <div className="bg-white rounded-2xl border border-gray-200/90 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">À valider / En attente</p>
              {toValidate.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                  {toValidate.length} signalé{toValidate.length > 1 ? "s" : ""}
                </span>
              )}
            </div>
            <p className={`font-serif text-2xl font-bold mt-1 ${toValidate.length > 0 ? "text-amber-600" : "text-gray-900"}`}>
              {accounting.pendingFcfa.toLocaleString("fr-FR")}{" "}
              <span className="text-xs font-sans font-semibold text-gray-400">FCFA</span>
            </p>
            <p className="text-[11px] text-gray-500 mt-1.5">
              {allPending.length} en attente · {failed.length} refusé{failed.length > 1 ? "s" : ""}
            </p>
          </div>
        </div>
      </div>

      {/* Onglets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 rounded-2xl bg-gray-100 border border-gray-200/80 gap-1">
          <button
            type="button"
            onClick={() => setTab("paiements")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
              tab === "paiements" ? "bg-white text-black shadow-sm" : "text-gray-600 hover:text-black"
            }`}
          >
            <Clock size={15} />
            Paiements &amp; Compta
            {toValidate.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">{toValidate.length}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("corbeille")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
              tab === "corbeille" ? "bg-white text-black shadow-sm" : "text-gray-600 hover:text-black"
            }`}
          >
            <Trash2 size={15} />
            Corbeille
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                trashedItems.length > 0 ? "bg-gray-900 text-white" : "bg-gray-200 text-gray-600"
              }`}
            >
              {trashedItems.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("config")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
              tab === "config" ? "bg-white text-black shadow-sm" : "text-gray-600 hover:text-black"
            }`}
          >
            <Settings2 size={15} />
            Mes numéros Wave &amp; OM
          </button>
        </div>

        {tab === "paiements" && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 cursor-pointer"
            title="Exporter le journal comptable filtré au format Excel (CSV)"
          >
            <Download size={14} className="text-[#8f6f33]" />
            Exporter CSV comptable
          </button>
        )}
      </div>

      {/* ONGLET 1 : LISTE DES PAIEMENTS & FILTRES */}
      {tab === "paiements" && (
        <div className="space-y-4">
          {/* Barre de recherche + filtres avancés */}
          <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col md:flex-row gap-2.5">
              {/* Recherche N° facture / N° téléphone / client */}
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par N° facture (EV-...), N° téléphone, client ou modèle..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40 focus:border-[#b8924a] outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Effacer la recherche"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Filtre compte (Wave / OM) */}
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value as "all" | "wave" | "orange_money")}
                  aria-label="Filtrer par compte"
                  className="px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs font-bold text-gray-800 focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40 outline-none cursor-pointer"
                >
                  <option value="all">Tous les comptes</option>
                  <option value="wave">Wave uniquement</option>
                  <option value="orange_money">Orange Money uniquement</option>
                </select>

                {/* Filtre période */}
                <div className="relative">
                  <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <select
                    value={periodFilter}
                    onChange={(e) => setPeriodFilter(e.target.value as "all" | "today" | "7d" | "month")}
                    aria-label="Filtrer par période"
                    className="pl-8 pr-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs font-bold text-gray-800 focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40 outline-none cursor-pointer"
                  >
                    <option value="all">Toutes dates</option>
                    <option value="today">Aujourd&apos;hui</option>
                    <option value="7d">7 derniers jours</option>
                    <option value="month">Ce mois-ci</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Puces de statut */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "to_validate", label: `À valider (${toValidate.length || allPending.length})` },
                    { id: "completed", label: `Validés (${completed.length})` },
                    { id: "failed", label: `Refusés (${failed.length})` },
                    { id: "all", label: `Tous actifs (${activeItems.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      filter === f.id ? "bg-[#241b13] text-[#f0d999]" : "bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100"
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
                    setSearchQuery("");
                    setMethodFilter("all");
                    setPeriodFilter("all");
                  }}
                  className="text-xs font-bold text-[#8f6f33] hover:underline cursor-pointer"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>

            {/* Sous-total comptable de la sélection filtrée */}
            {(hasActiveFilters || filter === "completed" || filter === "all") && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-gray-100 text-xs">
                <span className="text-gray-500">
                  Affichage : <strong className="text-gray-900">{filteredSummary.count} facture{filteredSummary.count > 1 ? "s" : ""}</strong>
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-gray-600">
                    Total affiché : <strong className="text-gray-950">{filteredSummary.totalFcfa.toLocaleString("fr-FR")} FCFA</strong>
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    Dont validés : <strong>{filteredSummary.validatedFcfa.toLocaleString("fr-FR")} FCFA</strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          {loading ? (
            <div className="bg-white rounded-3xl border border-gray-200 p-12 text-center">
              <Loader2 className="w-8 h-8 mx-auto text-[#b8924a] animate-spin" />
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="bg-white rounded-3xl border border-gray-200 p-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500/60" />
              <p className="text-sm font-semibold text-gray-700">
                {hasActiveFilters
                  ? "Aucune facture ne correspond à votre recherche ou vos filtres."
                  : "Aucun paiement actif dans cette catégorie."}
              </p>
              <p className="text-xs text-gray-400">
                {hasActiveFilters
                  ? "Vérifiez le N° de facture (ex. EV-289387), le numéro de téléphone ou réinitialisez les filtres."
                  : "Dès qu'un client effectue un transfert Wave ou Orange Money, il apparaît ici."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleItems.map((item) => {
                const isWave = item.method === "wave";
                const isOm = item.method === "orange_money";
                const isSubmitted = item.status === "pending" && Boolean(item.submittedAt);
                const clientWa = waDigits(item.senderPhone || item.customer_phone);

                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl border p-4 sm:p-5 transition-all ${
                      isSubmitted ? "border-amber-300 ring-2 ring-amber-100" : "border-gray-200/90"
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-[#241b13] text-[#f0d999]">
                            {item.referenceCode}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              isWave
                                ? "bg-[#E8F5FD] text-[#0b6ea9]"
                                : isOm
                                  ? "bg-[#FFF2E8] text-[#c74f00]"
                                  : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {PAYMENT_METHOD_LABEL[item.method] || item.method}
                          </span>
                          {item.status === "completed" && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Validé
                            </span>
                          )}
                          {item.status === "failed" && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                              Refusé
                            </span>
                          )}
                          {isSubmitted && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                              Transfert signalé par le client
                            </span>
                          )}
                          {item.status === "pending" && !isSubmitted && (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                              En attente du transfert
                            </span>
                          )}
                          <span className="text-xs text-gray-400">{formatDate(item.submittedAt || item.created_at)}</span>
                        </div>

                        <p className="text-sm sm:text-base font-bold text-gray-950 truncate">{item.label}</p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
                          {item.customer_name && <span>Client : <strong>{item.customer_name}</strong></span>}
                          {item.customer_email && <span>{item.customer_email}</span>}
                          {item.senderPhone && (
                            <span className="font-mono font-bold text-gray-900 bg-gray-100 px-2 py-0.5 rounded-md">
                              N° validation : {item.senderPhone}
                            </span>
                          )}
                          {item.txRef && (
                            <span className="font-mono text-gray-700">Réf SMS : {item.txRef}</span>
                          )}
                        </div>
                        {item.failure_reason && (
                          <p className="text-xs text-red-600">Motif : {item.failure_reason}</p>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-2 shrink-0">
                        <p className="font-serif text-xl sm:text-2xl font-bold text-gray-950">
                          {item.amount.toLocaleString("fr-FR")} <span className="text-xs font-sans font-semibold text-gray-500">FCFA</span>
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          {item.status === "pending" && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleApprove(item)}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                              >
                                {busyId === item.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                Valider &amp; activer
                              </button>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleReject(item)}
                                className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                Refuser
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => {
                              setTrashTarget(item);
                              setTrashReason("Test interne");
                            }}
                            title="Déplacer dans la corbeille (ex. test interne)"
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-gray-600 text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors"
                          >
                            <Trash2 size={13} />
                            Supprimer
                          </button>
                        </div>

                        {clientWa && (
                          <a
                            href={`https://wa.me/${clientWa}?text=${encodeURIComponent(
                              item.status === "completed"
                                ? `Bonjour ${item.customer_name || ""} ✨ Votre paiement Evenium (${item.referenceCode}) est validé ! Votre invitation est désormais active.`
                                : `Bonjour ${item.customer_name || ""}, nous avons bien reçu votre demande de paiement Evenium (${item.referenceCode}).`,
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            <MessageCircle size={12} /> Écrire au client sur WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ONGLET 2 : CORBEILLE (TRANSPARENCE & HISTORIQUE DES SUPPRESSIONS / TESTS) */}
      {tab === "corbeille" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-gray-200 bg-[#faf7f2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <Trash2 size={16} className="text-[#8f6f33]" />
                Corbeille des paiements supprimés ({trashedItems.length})
              </p>
              <p className="text-xs text-gray-600">
                Ces paiements (tests internes, doublons…) sont <strong>exclus de votre comptabilité et de vos rapprochements Wave / Orange Money</strong>, tout en restant consultables et restaurables ici pour la transparence.
              </p>
              {trashedItems.length > 0 && (
                <p className="text-[11px] text-gray-500">
                  Volume écarté de la comptabilité :{" "}
                  <span className="line-through font-semibold">{accounting.trashedFcfa.toLocaleString("fr-FR")} FCFA</span>
                </p>
              )}
            </div>

            {trashedItems.length > 0 && (
              <button
                type="button"
                disabled={emptyingTrash}
                onClick={handleEmptyTrash}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 disabled:opacity-50 cursor-pointer"
              >
                {emptyingTrash ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                Vider la corbeille
              </button>
            )}
          </div>

          {trashedItems.length > 0 && (
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={trashSearchQuery}
                onChange={(e) => setTrashSearchQuery(e.target.value)}
                placeholder="Rechercher dans la corbeille par N° facture, numéro ou motif..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#b8924a]/40 outline-none"
              />
              {trashSearchQuery && (
                <button
                  type="button"
                  onClick={() => setTrashSearchQuery("")}
                  aria-label="Effacer"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="bg-white rounded-3xl border border-gray-200 p-12 text-center">
              <Loader2 className="w-8 h-8 mx-auto text-[#b8924a] animate-spin" />
            </div>
          ) : visibleTrashedItems.length === 0 ? (
            <div className="bg-white rounded-3xl border border-gray-200 p-10 text-center space-y-2">
              <Trash2 className="w-10 h-10 mx-auto text-gray-300" />
              <p className="text-sm font-semibold text-gray-700">
                {trashSearchQuery ? "Aucun élément correspondant dans la corbeille." : "La corbeille est vide."}
              </p>
              <p className="text-xs text-gray-400">
                Lorsque vous supprimez un paiement test ou un doublon, il apparaît ici pour garder une trace transparente.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleTrashedItems.map((item) => {
                const isWave = item.method === "wave";
                const isOm = item.method === "orange_money";
                return (
                  <div
                    key={item.id}
                    className="bg-white/90 rounded-2xl border border-dashed border-gray-300 p-4 sm:p-5"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-gray-800 text-gray-100">
                            {item.referenceCode}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              isWave
                                ? "bg-[#E8F5FD] text-[#0b6ea9]"
                                : isOm
                                  ? "bg-[#FFF2E8] text-[#c74f00]"
                                  : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {PAYMENT_METHOD_LABEL[item.method] || item.method}
                          </span>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                            Statut d&apos;origine : {item.status === "completed" ? "Validé" : item.status === "failed" ? "Refusé" : "En attente"}
                          </span>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                            Motif : {item.trashedReason || "Supprimé"}
                          </span>
                        </div>

                        <p className="text-sm font-bold text-gray-700 truncate">{item.label}</p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                          {item.customer_name && <span>Client : <strong>{item.customer_name}</strong></span>}
                          {item.senderPhone && (
                            <span className="font-mono bg-gray-100 px-2 py-0.5 rounded-md text-gray-700">
                              N° : {item.senderPhone}
                            </span>
                          )}
                          <span>Créé le {formatDate(item.created_at)}</span>
                          {item.trashedAt && (
                            <span className="text-red-600 font-medium">
                              Mis en corbeille le {formatDate(item.trashedAt)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-2 shrink-0">
                        <p className="font-serif text-lg sm:text-xl font-bold text-gray-400 line-through">
                          {item.amount.toLocaleString("fr-FR")} <span className="text-xs font-sans">FCFA</span>
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleRestore(item)}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === item.id ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                            Restaurer
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handlePermanentDelete(item)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 size={13} />
                            Supprimer définitivement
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
      )}

      {/* ONGLET 2 : CONFIGURATION DES NUMÉROS WAVE & ORANGE MONEY */}
      {tab === "config" && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-3xl border border-gray-200/90 p-5 sm:p-7 space-y-5 max-w-2xl">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-gray-100">
            <div>
              <h2 className="font-serif text-xl font-bold text-gray-950">Vos comptes de réception</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Ces numéros s&apos;affichent directement aux clients sur la page de paiement Evenium.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                className="w-5 h-5 accent-[#b8924a] rounded"
              />
              <span className="text-xs font-bold text-gray-800">Actif</span>
            </label>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                Nom du bénéficiaire affiché au client
              </label>
              <input
                type="text"
                value={settings.holderName}
                onChange={(e) => setSettings((s) => ({ ...s, holderName: e.target.value }))}
                placeholder="Ex. Evenium · Asia Fall"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#b8924a] focus:bg-white outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-[#1DA1F2]/30 bg-[#f5fbff] space-y-3">
                <p className="text-xs font-bold text-[#0b6ea9] flex items-center gap-1.5">
                  <Smartphone size={14} /> Compte Wave
                </p>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">Numéro Wave</label>
                  <input
                    type="tel"
                    value={settings.waveNumber}
                    onChange={(e) => setSettings((s) => ({ ...s, waveNumber: e.target.value }))}
                    placeholder="+221 77 123 45 67"
                    className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm font-mono focus:ring-2 focus:ring-[#1DA1F2] outline-none"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-[#FF6600]/30 bg-[#fff9f5] space-y-3">
                <p className="text-xs font-bold text-[#c74f00] flex items-center gap-1.5">
                  <Smartphone size={14} /> Compte Orange Money
                </p>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">Numéro Orange Money</label>
                  <input
                    type="tel"
                    value={settings.omNumber}
                    onChange={(e) => setSettings((s) => ({ ...s, omNumber: e.target.value }))}
                    placeholder="+221 77 123 45 67"
                    className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm font-mono focus:ring-2 focus:ring-[#FF6600] outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Délai de vérification affiché au client (minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={settings.waitMinutes}
                  onChange={(e) => setSettings((s) => ({ ...s, waitMinutes: Math.max(1, Number(e.target.value) || 5) }))}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-mono focus:ring-2 focus:ring-[#b8924a] focus:bg-white outline-none"
                />
                <p className="text-[11px] text-gray-400 mt-1">Ex. 5 minutes (affiché dès que le client clique sur « J&apos;ai payé »).</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Numéro WhatsApp d&apos;assistance <span className="text-gray-400 font-normal">(facultatif)</span>
                </label>
                <input
                  type="tel"
                  value={settings.whatsappNumber}
                  onChange={(e) => setSettings((s) => ({ ...s, whatsappNumber: e.target.value }))}
                  placeholder="+221 77 123 45 67"
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-mono focus:ring-2 focus:ring-[#b8924a] focus:bg-white outline-none"
                />
                <p className="text-[11px] text-gray-400 mt-1">Uniquement si le client a besoin d&apos;aide (aucune capture demandée).</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                Consigne supplémentaire <span className="text-gray-400 font-normal">(facultatif)</span>
              </label>
              <textarea
                rows={2}
                value={settings.instructions}
                onChange={(e) => setSettings((s) => ({ ...s, instructions: e.target.value }))}
                placeholder="Ex. Activation garantie en moins de 5 minutes après réception du transfert."
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-[#b8924a] focus:bg-white outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-black hover:bg-neutral-800 text-[#f0d999] text-sm font-bold shadow-md disabled:opacity-60 cursor-pointer"
          >
            {savingSettings ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Enregistrer mes numéros
          </button>
        </form>
      )}

      {/* MODALE DE MISE EN CORBEILLE */}
      {trashTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTrashTarget(null)}
        >
          <form
            onSubmit={handleConfirmTrash}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl border border-gray-200 shadow-2xl max-w-md w-full p-5 sm:p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <Trash2 size={18} />
                </div>
                <div>
                  <h3 className="font-serif text-lg font-bold text-gray-950">Déplacer dans la corbeille</h3>
                  <p className="text-xs text-gray-500">
                    Facture <strong className="font-mono text-gray-800">{trashTarget.referenceCode}</strong> ·{" "}
                    {trashTarget.amount.toLocaleString("fr-FR")} FCFA
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTrashTarget(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed bg-[#faf7f2] border border-[#eadfca] rounded-xl p-3">
              Ce paiement sera immédiatement <strong>retiré de votre comptabilité</strong> (Wave, Orange Money et total encaissé) et conservé dans l&apos;onglet <strong>Corbeille</strong> pour la transparence. Vous pourrez le restaurer à tout moment.
            </p>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-gray-700">Motif de suppression</label>
              <div className="flex flex-wrap gap-1.5">
                {TRASH_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setTrashReason(r)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      trashReason === r
                        ? "bg-[#241b13] text-[#f0d999] border-[#241b13]"
                        : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={trashReason}
                onChange={(e) => setTrashReason(e.target.value)}
                placeholder="Ex. Test de paiement Wave avant mise en ligne"
                className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#b8924a]/40 outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTrashTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busyId === trashTarget.id}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {busyId === trashTarget.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                Mettre à la corbeille
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
