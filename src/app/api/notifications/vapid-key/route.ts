import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Retourne la clé VAPID publique à l'exécution (runtime serveur),
 * ce qui évite les soucis de cache de build sur les variables NEXT_PUBLIC_*.
 */
export async function GET() {
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || "").trim();
  const hasPrivateKey = Boolean((process.env.VAPID_PRIVATE_KEY || "").trim());
  return NextResponse.json(
    { publicKey, hasPrivateKey },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
