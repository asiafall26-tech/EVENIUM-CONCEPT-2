"use client";

/**
 * Gestionnaire client des notifications Web Push (Application fermée).
 * Lit toujours la clé VAPID publique directement depuis le serveur (/api/notifications/vapid-key),
 * sans aucune dépendance aux variables Vercel côté navigateur.
 */

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    return reg;
  } catch (err) {
    console.error("Échec de l'enregistrement du Service Worker:", err);
    return null;
  }
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

async function fetchActiveVapidPublicKey(): Promise<{ publicKey: string; error?: string }> {
  try {
    const res = await fetch(`/api/notifications/vapid-key?t=${Date.now()}`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.publicKey) {
      return { publicKey: "", error: data?.error || "Impossible de récupérer la clé de notification du serveur." };
    }
    return { publicKey: String(data.publicKey).trim() };
  } catch {
    return { publicKey: "", error: "Connexion au serveur impossible. Réessayez dans un instant." };
  }
}

export async function subscribeToPush(
  customUserId?: string,
  options: { resetFirst?: boolean } = {},
): Promise<{ success: boolean; error?: string; subscription?: PushSubscription }> {
  if (!isPushSupported()) {
    return {
      success: false,
      error: "Sur iPhone, ouvrez d'abord le site dans Safari → Partager → « Sur l'écran d'accueil », puis ouvrez cette icône Evenium.",
    };
  }

  try {
    // 1. Clé publique fraîche depuis le serveur (stockée en base Supabase)
    const { publicKey, error: keyErr } = await fetchActiveVapidPublicKey();
    if (!publicKey) {
      return { success: false, error: keyErr || "Clé de notification indisponible." };
    }

    // 2. Permission système
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        success: false,
        error: "Notifications refusées. Autorisez-les dans Réglages → Notifications → Evenium sur votre téléphone.",
      };
    }

    // 3. Nettoyage d'éventuels anciens abonnements / service workers périmés
    if (options.resetFirst) {
      const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
      for (const r of regs) {
        const oldSub = await r.pushManager.getSubscription().catch(() => null);
        if (oldSub) await oldSub.unsubscribe().catch(() => {});
        await r.unregister().catch(() => {});
      }
    }

    const reg = await registerServiceWorker();
    if (!reg) {
      return { success: false, error: "Impossible d'initialiser le service d'arrière-plan." };
    }

    const readyReg = await navigator.serviceWorker.ready;

    // Toujours supprimer un éventuel ancien abonnement local qui utiliserait une ancienne clé VAPID
    const existing = await readyReg.pushManager.getSubscription().catch(() => null);
    if (existing) {
      await existing.unsubscribe().catch(() => {});
    }

    // 4. Nouvel abonnement tout propre avec la clé active
    const convertedVapidKey = urlBase64ToUint8Array(publicKey);
    const subscription = await readyReg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: convertedVapidKey as unknown as BufferSource,
    });

    // 5. Enregistrement côté serveur Evenium
    const subJson = subscription.toJSON();
    const res = await fetch("/api/notifications/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...subJson,
        userId: customUserId,
        resetFirst: Boolean(options.resetFirst),
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errData.error || "Erreur lors de l'enregistrement sur le serveur.",
      };
    }

    return { success: true, subscription };
  } catch (err: unknown) {
    console.error("Erreur d'abonnement push:", err);
    return { success: false, error: err instanceof Error ? err.message : "Erreur inconnue lors de l'activation." };
  }
}

/** Supprime les anciens réglages sur cet appareil et en base, puis réactive proprement à neuf. */
export async function resetAndSubscribeToPush(
  customUserId?: string,
): Promise<{ success: boolean; error?: string; subscription?: PushSubscription }> {
  return subscribeToPush(customUserId, { resetFirst: true });
}

/**
 * Synchronise silencieusement l'abonnement Push actif avec le compte utilisateur,
 * si la permission a déjà été accordée.
 */
export async function autoSyncPushSubscription(customUserId?: string): Promise<void> {
  if (!isPushSupported()) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

  try {
    const reg = await registerServiceWorker();
    if (!reg) return;
    const readyReg = await navigator.serviceWorker.ready;
    const subscription = await readyReg.pushManager.getSubscription();
    if (!subscription) return;

    const subJson = subscription.toJSON();
    await fetch("/api/notifications/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...subJson,
        userId: customUserId,
      }),
    });
  } catch (err) {
    console.warn("Échec synchronisation automatique push:", err);
  }
}

export async function unsubscribeFromPush(): Promise<{ success: boolean; error?: string }> {
  if (!isPushSupported()) return { success: false };
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const subscription = reg ? await reg.pushManager.getSubscription() : null;
    if (subscription) {
      await fetch("/api/notifications/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      });
      await subscription.unsubscribe();
    }
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Erreur désactivation" };
  }
}
