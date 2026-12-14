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

/**
 * Envoie une notification Push Web native au(x) terminal(aux) d'un utilisateur,
 * même si son navigateur est fermé ou son smartphone verrouillé.
 */
export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
): Promise<{ success: boolean; sentCount: number; error?: string }> {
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
      tag: payload.tag || "evenium-alert",
      icon: payload.icon || "/icon.png",
      badge: payload.badge || "/apple-icon.png",
    });

    let sentCount = 0;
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
          await webpush.sendNotification(pushSubscription, jsonPayload);
          sentCount++;
        } catch (err: unknown) {
          const status = (err as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410 || status === 401 || status === 403) {
            expiredEndpoints.push(sub.endpoint);
          } else {
            console.error("[push] Erreur envoi:", sub.endpoint, err);
          }
        }
      }),
    );

    for (const ep of expiredEndpoints) {
      await deletePushSubscriptionByEndpoint(ep).catch(() => {});
    }

    return { success: true, sentCount };
  } catch (err: unknown) {
    console.error("[push] Erreur générale sendPushToUser:", err);
    return { success: false, sentCount: 0, error: err instanceof Error ? err.message : "Erreur push" };
  }
}
