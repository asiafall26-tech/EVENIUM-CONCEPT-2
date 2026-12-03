import { NextRequest } from "next/server";
import sharp from "sharp";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { inviteCoverUrl } from "@/lib/inviteCover";

export const runtime = "nodejs";

/**
 * Vignette d'aperçu d'une invitation (WhatsApp, SMS, réseaux) :
 * la couverture du modèle acheté, recadrée en 1200 × 630 et servie en JPEG léger.
 * WhatsApp ignore les images trop lourdes et affiche sinon l'icône du site.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const baseUrl = req.nextUrl.origin;
  let source = `${baseUrl}/invit-velours-cover.jpg`;

  try {
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      const admin = getSupabaseAdmin();
      const { data: event } = await admin.from("events").select("invitation_model_id, invitation_content").eq("id", id).maybeSingle();
      if (event) source = await inviteCoverUrl(admin, event, baseUrl);
    }
    const res = await fetch(source, { cache: "no-store" });
    if (!res.ok) throw new Error(`image ${res.status}`);
    const input = Buffer.from(await res.arrayBuffer());
    const jpeg = await sharp(input)
      .rotate()
      .resize(1200, 630, { fit: "cover", position: "attention" })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(jpeg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(jpeg.length),
        // Les plateformes gardent l'aperçu en cache : une journée côté CDN suffit
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    // Dernier recours : l'image d'origine
    return Response.redirect(source, 302);
  }
}
