// Service Worker Evenium pour les notifications Push en arrière-plan (iOS & Android en veille)
// sw-version: 2026-12-14-ios-standby-v3

const PREFS_CACHE = "evenium-push-prefs";
const PREFS_KEY = "/__ev_push_prefs__";
const DEFAULT_PREFS = { silent: false, vibrate: [250, 100, 250, 100, 350] };

async function readPushPrefs() {
  try {
    const cache = await caches.open(PREFS_CACHE);
    const res = await cache.match(PREFS_KEY);
    if (!res) return DEFAULT_PREFS;
    const parsed = await res.json();
    return {
      silent: Boolean(parsed?.silent),
      vibrate: Array.isArray(parsed?.vibrate) ? parsed.vibrate : DEFAULT_PREFS.vibrate,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

async function writePushPrefs(prefs) {
  try {
    const cache = await caches.open(PREFS_CACHE);
    await cache.put(
      PREFS_KEY,
      new Response(JSON.stringify(prefs || DEFAULT_PREFS), {
        headers: { "Content-Type": "application/json" },
      }),
    );
  } catch {
    // ignore
  }
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "EV_SET_PUSH_PREFS") {
    event.waitUntil(writePushPrefs(event.data.prefs));
  }
});

self.addEventListener("push", (event) => {
  let data = {
    title: "Evenium",
    body: "Vous avez une nouvelle notification.",
    icon: "/icon.png",
    badge: "/apple-icon.png",
    url: "/dashboard",
    tag: "evenium-alert",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) data.body = text;
    }
  }

  const tagStr = String(data.tag || "");
  const urlStr = String(data.url || "");
  const kind =
    tagStr.includes("pay") || urlStr.includes("/paiements")
      ? "payment"
      : tagStr.includes("rsvp")
        ? "rsvp"
        : tagStr.includes("devis")
          ? "devis"
          : tagStr.includes("msg") || urlStr.includes("/messages")
            ? "message"
            : "default";

  event.waitUntil(
    (async () => {
      const prefs = await readPushPrefs();

      const options = {
        body: data.body || "Nouvelle notification Evenium.",
        icon: data.icon || "/icon.png",
        badge: data.badge || "/apple-icon.png",
        tag: data.tag || `evenium-${Date.now()}`,
        data: {
          url: data.url || "/dashboard",
          kind,
        },
      };

      // Sur iOS Safari, n'ajouter `silent: true` que si explicitement muet (omettre sinon pour le son natif)
      if (prefs.silent) {
        options.silent = true;
      } else if (Array.isArray(prefs.vibrate) && prefs.vibrate.length > 0) {
        options.vibrate = prefs.vibrate;
      }

      try {
        await self.registration.showNotification(data.title || "Evenium", options);
      } catch {
        // Repli minimal garanti pour éviter qu'iOS ne révoque les permissions push
        await self.registration.showNotification(data.title || "Evenium", {
          body: data.body || "Nouvelle notification Evenium.",
          data: { url: data.url || "/dashboard", kind },
        });
      }

      // Si une fenêtre Evenium est déjà ouverte au premier plan, jouer aussi la sonnerie personnalisée
      try {
        const windowClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const client of windowClients) {
          client.postMessage({ type: "EV_PUSH_RECEIVED", kind, title: data.title, body: data.body });
        }
      } catch {
        // Ignorer en veille / app fermée
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "close") return;

  const targetUrl = (event.notification.data && event.notification.data.url) || "/dashboard";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          if (client.url === targetUrl || client.url.includes(targetUrl)) {
            return client.focus();
          }
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    }),
  );
});
