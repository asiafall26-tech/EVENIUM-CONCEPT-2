import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ModelPreview from "./ModelPreview";
import { isCoverUrl, isModelSrc } from "@/lib/modelPreview";
import { createClient } from "@/utils/supabase/server";
import { defaultClassification, mockInvitationModels } from "@/data/mock/invitations";
import { classificationOf, fetchModelDefaults, modelCoverOf, modelNameOf } from "@/lib/modelDefaults";
import { fetchCustomModel, isCustomModelId } from "@/lib/customModels";
import { fetchModelPrices, resolveModelPrice } from "@/lib/modelPricing";

export const metadata: Metadata = {
  title: "Invitation | Evenium",
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Nom, couverture et tarif effectif d'un modèle, d'après son identifiant (modèle Evenium ou importé) */
async function modelInfo(supabase: Supabase, id: string | null | undefined) {
  if (!id) return null;
  const prices = await fetchModelPrices(supabase, true);
  if (isCustomModelId(id)) {
    const m = await fetchCustomModel(supabase, id.replace(/^custom:/, ""));
    return m
      ? {
          name: m.name,
          cover: m.cover_url,
          priceFcfa: resolveModelPrice(`custom:${m.slug}`, m.invitation_type, prices),
        }
      : null;
  }
  const native = mockInvitationModels.find((m) => m.id === id);
  if (!native) return null;
  const rows = await fetchModelDefaults(supabase);
  const cls = classificationOf(rows[id], defaultClassification(id));
  return {
    name: modelNameOf(rows[id], native.name),
    cover: modelCoverOf(rows[id], native.thumbnail),
    priceFcfa: resolveModelPrice(id, cls.type, prices),
  };
}

/** Le modèle derrière une page d'invitation : démo, modèle importé ou invitation d'un événement */
async function infoFor(src: string) {
  const supabase = await createClient();
  const custom = src.match(/^\/m\/([a-z0-9-]+)\//);
  if (custom) return modelInfo(supabase, `custom:${custom[1]}`);
  const invite = src.match(/^\/invite\/([\w-]+)$/);
  if (invite) {
    const { data } = await supabase.from("events").select("invitation_model_id").eq("id", invite[1]).maybeSingle();
    return modelInfo(supabase, data?.invitation_model_id);
  }
  return modelInfo(supabase, mockInvitationModels.find((m) => m.liveUrl === src)?.id);
}

export default async function ApercuPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const src = one(sp.src);
  if (!isModelSrc(src)) redirect("/invitations");
  let name = one(sp.name).slice(0, 120);
  let cover = one(sp.cover);
  const category = one(sp.cat) || one(sp.category) || "";
  const isGuestInvite = src.startsWith("/invite/");
  const info = await infoFor(src).catch(() => null);
  name ||= info?.name ?? "";
  if (!isCoverUrl(cover)) cover = info?.cover ?? "";
  return (
    <ModelPreview
      src={src}
      name={name || "Invitation"}
      cover={isCoverUrl(cover) ? cover : null}
      category={category}
      priceFcfa={isGuestInvite ? undefined : info?.priceFcfa}
      // Lien envoyé aux invités : pas de retour vers la galerie des modèles
      showBack={!isGuestInvite}
    />
  );
}
