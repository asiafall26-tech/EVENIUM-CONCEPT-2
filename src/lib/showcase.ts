/**
 * Vitrine de la page d'accueil : les modèles en ligne, avec le nom, le classement et la couverture choisis
 * dans le studio des modèles. Les modèles importés publiés y figurent en premier (les plus récents).
 */
import { defaultClassification, mockInvitationModels, showcaseModelIds, type InvitationModel } from "@/data/mock/invitations";
import { classificationOf, hiddenModelIds, modelCoverOf, modelNameOf, type ModelDefaultRow } from "@/lib/modelDefaults";
import { customModelId, customModelUrl, type CustomModelRow } from "@/lib/customModels";

export const SHOWCASE_SIZE = 8;

export function buildShowcase(rows: Record<string, ModelDefaultRow>, customs: CustomModelRow[]): InvitationModel[] {
  const hidden = hiddenModelIds(rows);
  const builtIn = mockInvitationModels
    .filter((m) => !hidden.has(m.id))
    .map((m) => {
      const c = classificationOf(rows[m.id], defaultClassification(m.id));
      return {
        ...m,
        name: modelNameOf(rows[m.id], m.name),
        thumbnail: modelCoverOf(rows[m.id], m.thumbnail),
        type: c.type,
        category: (c.events[0] ?? m.category) as InvitationModel["category"],
        events: c.events,
      };
    });
  const imported: InvitationModel[] = customs
    .filter((m) => m.status === "published")
    .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
    .map((m) => ({
      id: customModelId(m.slug),
      name: m.name,
      type: m.invitation_type,
      category: (m.event_types?.[0] ?? "Mariage") as InvitationModel["category"],
      events: Array.isArray(m.event_types) ? m.event_types : [],
      thumbnail: m.cover_url || "/invit-velours-cover.jpg",
      isPremium: true,
      description: "Création exclusive Evenium, personnalisable de A à Z.",
      liveUrl: customModelUrl(m),
    }));
  return [
    ...imported,
    ...builtIn,
  ];
}

const eventsOf = (m: InvitationModel): string[] =>
  (Array.isArray(m.events) && m.events.length ? m.events : [m.category]).map((e) => String(e || "").toLowerCase());

const isEvent = (m: InvitationModel, evt: string) => {
  const e = evt.toLowerCase();
  return eventsOf(m).some((x) => x === e || x.startsWith(e));
};

/** Cœur du marché en tête de la vitrine : mariage, puis baptême, puis le reste (ordre conservé). */
export function featureCoreEvents(models: InvitationModel[]): InvitationModel[] {
  const rank = (m: InvitationModel) =>
    m.type === "voeu" || m.type === "couple" || m.type === "mot_doux" ? 3 : isEvent(m, "mariage") ? 0 : isEvent(m, "baptême") ? 1 : 2;
  return models
    .map((m, i) => ({ m, i }))
    .sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i)
    .map((x) => x.m);
}
