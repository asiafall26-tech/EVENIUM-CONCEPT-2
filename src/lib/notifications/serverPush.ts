import webpush from "web-push";
import {
  deletePushSubscriptionByEndpoint,
  getVapidKeys,
  listPushSubscriptions,
} from "@/lib/notifications/vapidStore";

interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

export interface SendPushResult {
  success: boolean;
  sentCount: number;
  expiredCount?: number;
  vapidMismatch?: boolean;
  error?: string;
}

/**
 * Envoie une notification Push Web native au(x) terminal(aux) d'un utilisateur,
 * même si son navigateur est fermé ou son smartphone verrouillé (veille iOS/Android).
 */
export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
): Promise<SendPushResult> {
  try {
    const keys = await getVapidKeys();
    webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);

    const subscriptions = await listPushSubscriptions(userId);
    if (!subscriptions.length) {
      return { success: true, sentCount: 0 };
    }

    const jsonPayload = JSON.stringify({
      title: payload.title || "Evenium",
      body: payload.body || "",
      url: payload.url || "/admin/paiements",
      tag: payload.tag || `evenium-${Date.now()}`,
      icon: payload.icon || "/icon.png",
      badge: payload.badge || "/apple-icon.png",
    });

    // Urgency: high (apns-priority: 10) + TTL 24h indispensables pour réveiller iOS / Android en veille
    const sendOptions: webpush.RequestOptions = {
      urgency: "high",
      TTL: 86400,
    };

    let sentCount = 0;
    let vapidMismatch = false;
    const expiredEndpoints: string[] = [];

    await Promise.all(
      subscriptions.map(async (sub) => {
        const pushSubscription = {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        };

        try {
          await webpush.sendNotification(pushSubscription, jsonPayload, sendOptions);
          sentCount++;
        } catch (err: unknown) {
          const webErr = err as { statusCode?: number; body?: string; message?: string };
          const status = webErr?.statusCode;
          const bodyStr = String(webErr?.body || webErr?.message || "");
          const isKeyMismatch =
            status === 400 &&
            (bodyStr.includes("VapidPkHashMismatch") || bodyStr.includes("BadJwtToken") || bodyStr.includes("InvalidToken"));

          if (isKeyMismatch) {
            vapidMismatch = true;
            expiredEndpoints.push(sub.endpoint);
            console.warn("[push] Clé VAPID obsolète détectée (nettoyage auto):", sub.endpoint, bodyStr);
          } else if (status === 404 || status === 410 || status === 401 || status === 403) {
            expiredEndpoints.push(sub.endpoint);
          } else {
            console.error("[push] Erreur envoi:", sub.endpoint, status, bodyStr);
          }
        }
      }),
    );

    for (const ep of expiredEndpoints) {
      await deletePushSubscriptionByEndpoint(ep).catch(() => {});
    }

    return {
      success: true,
      sentCount,
      expiredCount: expiredEndpoints.length,
      vapidMismatch,
    };
  } catch (err: unknown) {
    console.error("[push] Erreur générale sendPushToUser:", err);
    return { success: false, sentCount: 0, error: err instanceof Error ? err.message : "Erreur push" };
  }
}
