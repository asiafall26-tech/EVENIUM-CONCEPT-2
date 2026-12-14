"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MessageCircle,
  Play,
  RefreshCw,
  Save,
  Send,
  Settings2,
  Smartphone,
  Volume2,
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
  getAdminPaymentsListAction,
  getDirectPaymentSettingsAdminAction,
  rejectAdminPaymentAction,
  saveDirectPaymentSettingsAdminAction,
  type AdminPaymentItem,
} from "@/app/actions/paymentActions";
import type { DirectPaymentSettings } from "@/lib/payments/directConfig";
import { PAYMENT_METHOD_LABEL } from "@/lib/payments/pricing";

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

export default function AdminPaiementsPage() {
  const [tab, setTab] = useState<"paiements" | "config">("paiements");
  const [filter, setFilter] = useState<"to_validate" | "pending" | "completed" | "failed" | "all">("to_validate");
  const [items, setItems] = useState<AdminPaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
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
        const submittedNow = r.items.filter((i) => i.status === "pending" && Boolean(i.submittedAt));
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

  const toValidate = useMemo(
    () => items.filter((i) => i.status === "pending" && (i.flow === "direct" ? Boolean(i.submittedAt) : false)),
    [items],
  );
  const allPending = useMemo(() => items.filter((i) => i.status === "pending"), [items]);
  const completed = useMemo(() => items.filter((i) => i.status === "completed"), [items]);
  const failed = useMemo(() => items.filter((i) => i.status === "failed"), [items]);

  const visibleItems = useMemo(() => {
    if (filter === "to_validate") return toValidate.length > 0 ? toValidate : allPending;
    if (filter === "pending") return allPending;
    if (filter === "completed") return completed;
    if (filter === "failed") return failed;
    return items;
  }, [filter, toValidate, allPending, completed, failed, items]);

  const totalValidatedFcfa = useMemo(
    () => completed.reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0),
    [completed],
  );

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
    showToast(true, `Paiement ${item.referenceCode} validé : accès client activé !`);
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

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Signalés à valider</p>
          <p className={`text-2xl font-bold mt-1 ${toValidate.length > 0 ? "text-amber-600" : "text-gray-900"}`}>
            {toValidate.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">En attente total</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{allPending.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Encaissé validé</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{totalValidatedFcfa.toLocaleString("fr-FR")} F</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Canaux actifs</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${settings.waveNumber || settings.waveLink ? "bg-[#E8F5FD] text-[#0b6ea9]" : "bg-gray-100 text-gray-400"}`}>
              Wave
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${settings.omNumber ? "bg-[#FFF2E8] text-[#c74f00]" : "bg-gray-100 text-gray-400"}`}>
              Orange Money
            </span>
          </div>
        </div>
      </div>

      {/* Onglets */}
      <div className="inline-flex p-1 rounded-2xl bg-gray-100 border border-gray-200/80">
        <button
          type="button"
          onClick={() => setTab("paiements")}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
            tab === "paiements" ? "bg-white text-black shadow-sm" : "text-gray-600 hover:text-black"
          }`}
        >
          <Clock size={15} />
          Paiements à valider
          {toValidate.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">{toValidate.length}</span>
          )}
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

      {/* ONGLET 1 : LISTE DES PAIEMENTS */}
      {tab === "paiements" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "to_validate", label: `À valider (${toValidate.length || allPending.length})` },
                { id: "completed", label: `Validés (${completed.length})` },
                { id: "failed", label: `Refusés (${failed.length})` },
                { id: "all", label: `Tous (${items.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  filter === f.id ? "bg-[#241b13] text-[#f0d999]" : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="bg-white rounded-3xl border border-gray-200 p-12 text-center">
              <Loader2 className="w-8 h-8 mx-auto text-[#b8924a] animate-spin" />
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="bg-white rounded-3xl border border-gray-200 p-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500/60" />
              <p className="text-sm font-semibold text-gray-700">Aucun paiement dans cette catégorie.</p>
              <p className="text-xs text-gray-400">Dès qu&apos;un client effectue un transfert Wave ou Orange Money, il apparaît ici.</p>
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
                              N° émetteur : {item.senderPhone}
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

                        {item.status === "pending" && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleApprove(item)}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                            >
                              {busyId === item.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                              Valider &amp; activer
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleReject(item)}
                              className="px-3 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              Refuser
                            </button>
                          </div>
                        )}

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
    </div>
  );
}
