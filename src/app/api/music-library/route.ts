import { NextResponse } from "next/server";
import { getActiveTracks } from "@/app/actions/musicLibrary";

export const dynamic = "force-dynamic";

/** Banque de sons Evenium (morceaux actifs), lue par l'éditeur des modèles (public/ev-studio.js). */
export async function GET() {
  const { data } = await getActiveTracks();
  return NextResponse.json(
    {
      tracks: data.map((t) => ({
        id: t.id,
        title: t.artist ? `${t.title} - ${t.artist}` : t.title,
        url: t.audio_url,
        start: t.excerpt_start || 0,
        end: t.excerpt_end || 0,
      })),
    },
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } }
  );
}
