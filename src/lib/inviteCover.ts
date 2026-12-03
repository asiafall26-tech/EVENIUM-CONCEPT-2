import type { SupabaseClient } from "@supabase/supabase-js";
import { isCustomModelId, slugOfModelId } from "@/lib/customModels";

/**
 * Image d'aperçu d'une invitation (vignette WhatsApp / réseaux) :
 * photo des hôtes si elle existe, sinon la couverture du modèle acheté.
 * Renvoie une adresse absolue.
 */
export async function inviteCoverUrl(
  admin: SupabaseClient,
  event: { invitation_model_id?: string | null; invitation_content?: unknown },
  baseUrl: string
): Promise<string> {
  const raw = (event.invitation_content as any) ?? {};
  const content = raw.values ?? raw;
  const customPhoto = content.photo || content.couple_photo || content.cover_image || content.hero_image || content.image_principale;

  let imageUrl = "/invit-velours-cover.jpg";
  const modelId = event.invitation_model_id || "";

  if (typeof customPhoto === "string" && customPhoto.trim()) {
    imageUrl = customPhoto.trim();
  } else if (isCustomModelId(modelId)) {
    const { data } = await admin.from("custom_invitation_models").select("cover_url").eq("slug", slugOfModelId(modelId)).maybeSingle();
    if (data?.cover_url) imageUrl = data.cover_url;
  } else if (modelId.includes("sceau")) imageUrl = "/invit-sceau-dor-cover.jpg";
  else if (modelId.includes("ivoire")) imageUrl = "/invit-ivoire-cover.jpg";
  else if (modelId.includes("rose-or")) imageUrl = "/invit-rose-or-cover.jpg";
  else if (modelId.includes("anniversaire")) imageUrl = "/invit-anniversaire-cover.jpg";

  if (!/^https?:\/\//i.test(imageUrl)) imageUrl = `${baseUrl}${imageUrl.startsWith("/") ? "" : "/"}${imageUrl}`;
  return imageUrl;
}
