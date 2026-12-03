import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Configuration Supabase manquante.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function isAdminRequest() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await getSupabaseAdmin().from("profiles").select("role").eq("id", user.id).single();
  return data?.role === "admin";
}

const IMAGE_RE = /\.(jpg|jpeg|png|webp|gif|avif|heic|heif)$/i;
const AUDIO_RE = /\.(mp3|m4a|wav|aac|ogg|flac|webm|weba|mp4)$/i;
const VIDEO_RE = /\.(mp4|webm|mov|avi|m4v|3gp)$/i;

/**
 * Génère une URL signée Supabase Storage pour téléverser directement un média volumineux
 * (audio jusqu'à 25 Mo, vidéo jusqu'à 50 Mo, image jusqu'à 15 Mo) sans passer par la limite
 * de 4,5 Mo des requêtes serverless Vercel.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const filename = String(body.filename || "media").trim();
    const mimeType = String(body.contentType || "").toLowerCase().trim();
    const requestedFolder = String(body.folder || "media").trim();
    const size = Number(body.size) || 0;
    const kindHint = String(body.kind || "").toLowerCase();

    const isAudio =
      kindHint === "audio" ||
      mimeType.startsWith("audio/") ||
      AUDIO_RE.test(filename);
    const isVideo =
      !isAudio &&
      (kindHint === "video" || mimeType.startsWith("video/") || VIDEO_RE.test(filename));
    const isImage =
      !isAudio &&
      !isVideo &&
      (kindHint === "image" || mimeType.startsWith("image/") || IMAGE_RE.test(filename));

    if (!isAudio && !isVideo && !isImage) {
      return NextResponse.json(
        { error: "Format non supporté. Choisissez une image, une vidéo ou un fichier audio (MP3, M4A, WAV, AAC)." },
        { status: 400 }
      );
    }

    const maxBytes = isVideo ? 50 * 1024 * 1024 : isAudio ? 25 * 1024 * 1024 : 15 * 1024 * 1024;
    if (size > maxBytes) {
      const maxMb = Math.round(maxBytes / (1024 * 1024));
      return NextResponse.json(
        { error: `Fichier trop lourd (${maxMb} Mo maximum).` },
        { status: 400 }
      );
    }

    const toLibrary = isAudio && requestedFolder === "library";
    if (toLibrary && !(await isAdminRequest())) {
      return NextResponse.json(
        { error: "Seul un administrateur peut ajouter des sons à la banque." },
        { status: 403 }
      );
    }

    const cleanFolder = requestedFolder.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
    // Nom de fichier ASCII strict (évite tout caractère spécial rejeté par Storage ou Safari)
    const rawExt = (filename.match(/\.([a-zA-Z0-9]{2,5})$/) || [])[1]?.toLowerCase() || (isAudio ? "mp3" : isVideo ? "mp4" : "jpg");
    const stem = filename
      .replace(/\.[^.]+$/, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 50) || "media";
    const cleanFileName = `${stem}.${rawExt}`;

    let filePath: string;
    if (isAudio) {
      filePath = `invitations/${toLibrary ? "library" : "music"}/${Date.now()}_${cleanFileName}`;
    } else {
      filePath = `invitations/${cleanFolder || "photos"}/${Date.now()}_${cleanFileName}`;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.storage
      .from("evenium_assets")
      .createSignedUploadUrl(filePath, { upsert: true });

    if (error || !data?.signedUrl) {
      console.error("Signed upload URL error:", error);
      return NextResponse.json(
        { error: error?.message || "Impossible de préparer l'envoi du fichier." },
        { status: 500 }
      );
    }

    const { data: pub } = supabase.storage.from("evenium_assets").getPublicUrl(filePath);
    const resolvedContentType =
      mimeType ||
      (isAudio ? "audio/mpeg" : isVideo ? "video/mp4" : "image/jpeg");

    return NextResponse.json({
      signedUrl: data.signedUrl,
      token: data.token,
      path: filePath,
      publicUrl: pub.publicUrl,
      contentType: resolvedContentType,
    });
  } catch (err: any) {
    console.error("API /api/upload/sign error:", err);
    return NextResponse.json(
      { error: err?.message || "Erreur interne lors de la préparation de l'envoi." },
      { status: 500 }
    );
  }
}
