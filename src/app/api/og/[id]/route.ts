import { NextRequest } from "next/server";
import sharp from "sharp";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { inviteCoverUrl } from "@/lib/inviteCover";

export const runtime = "nodejs";

const OG_W = 1200;
const OG_H = 630;
const INNER_MAX_W = 1120;
const INNER_MAX_H = 566;

/**
 * Compose intelligemment une vignette OpenGraph 1200×630 (WhatsApp, SMS, réseaux)
 * sans jamais couper arbitrairement les photos portrait ou carrées :
 * - Image déjà paysage (ratio 1.45–2.35) → plein cadre doux avec priorité au sujet.
 * - Image portrait, carrée ou panoramique extrême → photo ENTIÈRE centrée dans un écrin
 *   aux couleurs floutées de la couverture + fin cadre doré Evenium.
 */
async function buildSmartOgJpeg(input: Buffer): Promise<Buffer> {
  const normalized = await sharp(input).rotate().toBuffer();
  const meta = await sharp(normalized).metadata();
  const w = meta.width || OG_W;
  const h = meta.height || OG_H;
  const ratio = w / Math.max(1, h);

  // Cas 1 : Photo déjà paysage proche du format 1200×630 (1.91:1)
  if (ratio >= 1.45 && ratio <= 2.35) {
    return sharp(normalized)
      .resize(OG_W, OG_H, { fit: "cover", position: "attention" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  }

  // Cas 2 : Photo portrait / carrée / très haute → jamais coupée !
  // 1) Fond d'ambiance flouté et assombri aux teintes exactes de la photo
  const bgBuf = await sharp(normalized)
    .resize(OG_W, OG_H, { fit: "cover", position: "centre" })
    .blur(28)
    .modulate({ brightness: 0.42, saturation: 1.15 })
    .toBuffer();

  // 2) Photo de couverture 100% entière, parfaitement ajustée dans le cadre intérieur
  const fgRes = await sharp(normalized)
    .resize(INNER_MAX_W, INNER_MAX_H, { fit: "inside" })
    .png()
    .toBuffer({ resolveWithObject: true });

  const fw = fgRes.info.width;
  const fh = fgRes.info.height;
  const left = Math.round((OG_W - fw) / 2);
  const top = Math.round((OG_H - fh) / 2);
  const radius = 22;

  // Masque aux coins arrondis pour la photo centrale
  const roundedMask = Buffer.from(
    `<svg width="${fw}" height="${fh}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${fw}" height="${fh}" rx="${radius}" ry="${radius}" fill="#ffffff"/></svg>`,
  );

  const roundedFg = await sharp(fgRes.data)
    .ensureAlpha()
    .composite([{ input: roundedMask, blend: "dest-in" }])
    .png()
    .toBuffer();

  // Halo d'ombre douce + fin filet doré autour de la couverture entière
  const frameOverlay = Buffer.from(
    `<svg width="${OG_W}" height="${OG_H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="vig" cx="50%" cy="50%" r="72%">
          <stop offset="55%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="100%" stop-color="#0c0704" stop-opacity="0.48"/>
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="${OG_W}" height="${OG_H}" fill="url(#vig)"/>
      <rect x="${left - 2}" y="${top - 2}" width="${fw + 4}" height="${fh + 4}" rx="${radius + 2}" ry="${radius + 2}" fill="none" stroke="#d4af37" stroke-opacity="0.72" stroke-width="2.5"/>
    </svg>`,
  );

  return sharp(bgBuf)
    .composite([
      { input: roundedFg, left, top },
      { input: frameOverlay, left: 0, top: 0 },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

/**
 * Vignette d'aperçu d'une invitation, d'un vœu, d'un mot doux ou d'une invitation couple
 * (WhatsApp, SMS, réseaux) : cadrage intelligent en 1200 × 630 JPEG léger.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const baseUrl = req.nextUrl.origin;
  let source = `${baseUrl}/invit-velours-cover.jpg`;

  try {
    const admin = getSupabaseAdmin();

    if (/^[0-9a-f-]{36}$/i.test(id)) {
      const { data: event } = await admin
        .from("events")
        .select("invitation_model_id, invitation_content")
        .eq("id", id)
        .maybeSingle();
      if (event) source = await inviteCoverUrl(admin, event, baseUrl);
    } else if (/^c_/i.test(id)) {
      const { data: card } = await admin
        .from("cartes_virtuelles")
        .select("type, photo_url, template_id")
        .eq("id", id)
        .maybeSingle();
      if (card) {
        if (card.photo_url && typeof card.photo_url === "string" && card.photo_url.trim()) {
          const p = card.photo_url.trim();
          source = /^https?:\/\//i.test(p) ? p : `${baseUrl}${p.startsWith("/") ? "" : "/"}${p}`;
        } else if (card.type === "mot_doux") {
          source = `${baseUrl}/invit-rose-or-cover.jpg`;
        } else if (card.type === "invitation_couple") {
          source = `${baseUrl}/invit-sceau-dor-cover.jpg`;
        } else {
          source = `${baseUrl}/invit-ivoire-cover.jpg`;
        }
      }
    }

    const res = await fetch(source, { cache: "no-store" });
    if (!res.ok) throw new Error(`image ${res.status}`);
    const input = Buffer.from(await res.arrayBuffer());
    const jpeg = await buildSmartOgJpeg(input);

    return new Response(new Uint8Array(jpeg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(jpeg.length),
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return Response.redirect(source, 302);
  }
}
