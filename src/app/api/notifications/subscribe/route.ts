import { NextRequest, NextResponse } from "next/server";
import { createClient as createServerClient } from "@/utils/supabase/server";
import {
  clearPushSubscriptionsForUser,
  deletePushSubscriptionByEndpoint,
  savePushSubscription,
} from "@/lib/notifications/vapidStore";

export async function POST(req: NextRequest) {
  try {
    const supabaseUser = await createServerClient();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    const body = await req.json().catch(() => ({}));
    const { endpoint, keys, userId: bodyUserId, resetFirst } = body;

    const targetUserId = user?.id || bodyUserId;
    if (!targetUserId) {
      return NextResponse.json({ error: "Utilisateur non connecté." }, { status: 401 });
    }

    if (!endpoint || !keys || !keys.p256dh || !keys.auth) {
      return NextResponse.json({ error: "Données de souscription invalides." }, { status: 400 });
    }

    if (resetFirst) {
      await clearPushSubscriptionsForUser(targetUserId).catch(() => {});
    }

    await savePushSubscription({
      user_id: targetUserId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      device_type: req.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erreur serveur" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabaseUser = await createServerClient();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();

    const body = await req.json().catch(() => ({}));
    const { endpoint, resetAll, userId: bodyUserId } = body;

    if (resetAll) {
      const targetUserId = user?.id || bodyUserId;
      if (targetUserId) {
        await clearPushSubscriptionsForUser(targetUserId);
      }
      return NextResponse.json({ success: true });
    }

    if (!endpoint) {
      return NextResponse.json({ error: "Endpoint manquant." }, { status: 400 });
    }

    await deletePushSubscriptionByEndpoint(endpoint);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erreur serveur" }, { status: 500 });
  }
}
