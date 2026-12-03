export interface UploadResult {
  success: boolean;
  url?: string;
  path?: string;
  type?: "image" | "audio" | "video";
  error?: string;
}

async function parseSafeJson(res: Response): Promise<Record<string, any>> {
  const txt = await res.text();
  try {
    return JSON.parse(txt || "{}");
  } catch {
    return {
      error:
        res.status === 413
          ? "Fichier trop volumineux."
          : `Erreur lors de l'envoi (${res.status})`,
    };
  }
}

/**
 * Uploads an image, video or audio file to Supabase Storage.
 * Uses direct signed upload URLs (/api/upload/sign) for audio, video, and files > 3.5 MB
 * to bypass Vercel's 4.5 MB serverless body limit and prevent Safari JSON errors.
 */
export async function uploadMedia(
  file: File,
  folder: "photos" | "music" | "avatars" | "library" | "videos" = "photos"
): Promise<UploadResult> {
  try {
    const isAudio =
      folder === "music" ||
      folder === "library" ||
      file.type.startsWith("audio/") ||
      /\.(mp3|m4a|wav|aac|ogg|flac|webm|weba)$/i.test(file.name);
    const isVideo =
      !isAudio &&
      (folder === "videos" ||
        file.type.startsWith("video/") ||
        /\.(mp4|webm|mov|avi|m4v|3gp)$/i.test(file.name));
    const kind: "image" | "audio" | "video" = isAudio
      ? "audio"
      : isVideo
        ? "video"
        : "image";

    if (isAudio || isVideo || file.size > 3.5 * 1024 * 1024) {
      const ct =
        file.type ||
        (isAudio ? "audio/mpeg" : isVideo ? "video/mp4" : "image/jpeg");
      const signRes = await fetch("/api/upload/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name || `media.${isAudio ? "mp3" : isVideo ? "mp4" : "jpg"}`,
          contentType: ct,
          folder,
          size: file.size,
          kind,
        }),
      });
      const signed = await parseSafeJson(signRes);
      if (!signRes.ok || !signed.signedUrl || !signed.publicUrl) {
        return {
          success: false,
          error: signed.error || `Préparation de l'envoi impossible (${signRes.status})`,
        };
      }

      const putRes = await fetch(signed.signedUrl, {
        method: "PUT",
        headers: {
          "Content-Type": signed.contentType || ct,
          "x-upsert": "true",
        },
        body: file,
      });
      if (!putRes.ok) {
        return {
          success: false,
          error: `Échec de l'envoi du fichier (${putRes.status})`,
        };
      }

      return {
        success: true,
        url: signed.publicUrl,
        path: signed.path,
        type: kind,
      };
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);

    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });

    const data = await parseSafeJson(res);

    if (!res.ok || data.error) {
      return {
        success: false,
        error: data.error || `Erreur lors de l'envoi (${res.status})`,
      };
    }

    return {
      success: true,
      url: data.url,
      path: data.path,
      type: data.type || kind,
    };
  } catch (err: any) {
    const raw = err?.message || "";
    return {
      success: false,
      error:
        raw && !/expected pattern/i.test(raw)
          ? raw
          : "Impossible de téléverser ce fichier. Vérifiez son format et réessayez.",
    };
  }
}
