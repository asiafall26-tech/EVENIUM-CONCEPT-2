import { NextRequest } from "next/server";
import { GET as getWithPath } from "./[...path]/route";

export const dynamic = "force-dynamic";

/**
 * Route /m/<slug> sans chemin spécifié (ex: /m/henne-time ou /m/henne-time?canEdit=1) :
 * Sert automatiquement l'index.html du modèle correspondant.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return getWithPath(req, {
    params: Promise.resolve({
      slug,
      path: ["index.html"],
    }),
  });
}
