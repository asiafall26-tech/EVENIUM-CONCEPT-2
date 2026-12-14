import { NextResponse } from "next/server";
import { getVapidKeys } from "@/lib/notifications/vapidStore";

export const dynamic = "force-dynamic";

/**
 * Retourne la clé VAPID publique active (stockée en base Supabase, auto-générée si besoin).
 * Fonctionne sur tous les environnements sans configuration manuelle de variables Vercel.
 */
export async function GET() {
  try {
    const keys = await getVapidKeys();
    return NextResponse.json(
      { publicKey: keys.publicKey, hasPrivateKey: Boolean(keys.privateKey) },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { publicKey: "", hasPrivateKey: false, error: err instanceof Error ? err.message : "Erreur VAPID" },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }
}
