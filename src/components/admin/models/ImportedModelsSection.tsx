"use client";

import { useCallback, useEffect, useState } from "react";
import { FileArchive, Loader2, UploadCloud, VolumeX } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { BUILTIN_CUSTOM_MODELS, customModelId, customModelUrl, fetchCustomModel, fetchCustomModels, invalidateCustomModelsCache, type CustomModelRow } from "@/lib/customModels";
import { getCustomModelPrice, resolveModelPrice, type ModelPriceMap } from "@/lib/modelPricing";
import { suggestModelNames } from "@/lib/modelNaming";
import { modelMatchesQuery } from "@/lib/modelSearch";
import { removeModelSoundAction, saveModelPriceAction } from "@/app/actions/adminModelActions";
import { broadcastChange, subscribeToSync } from "@/lib/syncService";
import type { InvitationKind } from "@/lib/modelDefaults";
import ImportModelModal from "./ImportModelModal";
import AdminModelStudio from "./AdminModelStudio";
import ClassifyModal from "./ClassifyModal";
import CoverModal from "./CoverModal";
import ModelCard from "./ModelCard";
import PriceModelModal from "./PriceModelModal";
import RenameModelModal from "./RenameModelModal";

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function status(m: CustomModelRow) {
  if (m.status === "hidden") return { label: "Retiré du site", cls: "bg-gray-900/85 text-white" };
  if (m.status === "draft") return { label: "En préparation", cls: "bg-amber-100 text-amber-900" };
  if (m.draft_content && !same(m.draft_content, m.content)) return { label: "Modifications non publiées", cls: "bg-amber-100 text-amber-900" };
  return { label: "Publié", cls: "bg-[#b8924a] text-white" };
}

interface Props {
  kindFilter: "Tous" | InvitationKind;
  eventFilter: string;
  searchQuery?: string;
  modelPrices?: ModelPriceMap;
  onNotice: (n: { ok: boolean; text: string } | null) => void;
  onReload?: () => Promise<void> | void;
}

async function updateCustomModel(slug: string, patch: any) {
  const res = await fetch("/api/admin/custom-models", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, patch }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Mise à jour impossible.");
}

/** Modèles importés (ZIP / HTML) : import, studio, publication, retrait, classement, suppression. */
export default function ImportedModelsSection({ kindFilter, eventFilter, searchQuery = "", modelPrices = {}, onNotice, onReload }: Props) {
  const [supabase] = useState(() => createClient());
  const [models, setModels] = useState<CustomModelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editingModel, setEditingModel] = useState<CustomModelRow | null>(null);
  const [classifyingSlug, setClassifyingSlug] = useState<string | null>(null);
  const [coverSlug, setCoverSlug] = useState<string | null>(null);
  const [renamingSlug, setRenamingSlug] = useState<string | null>(null);
  const [pricingSlug, setPricingSlug] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    if (force) invalidateCustomModelsCache();
    setModels(await fetchCustomModels(supabase, { force }));
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(true);
    const unsub = subscribeToSync("models", () => {
      load(true);
      onReload?.();
    });
    return () => unsub();
  }, [load, onReload]);

  const act = async (m: CustomModelRow, action: () => Promise<void>, done: string) => {
    setBusy(m.slug);
    onNotice(null);
    try {
      await action();
      invalidateCustomModelsCache();
      onNotice({ ok: true, text: done });
      broadcastChange("models");
      await load(true);
      await onReload?.();
    } catch (e) {
      onNotice({ ok: false, text: e instanceof Error ? e.message : "Une erreur est survenue." });
    } finally {
      setBusy(null);
    }
  };

  const publish = (m: CustomModelRow, patch: Partial<CustomModelRow> = {}) =>
    updateCustomModel(m.slug, {
      ...patch,
      content: patch.content ?? m.draft_content ?? m.content,
      status: "published",
      published_at: new Date().toISOString(),
    });

  const remove = async (m: CustomModelRow) => {
    if (!confirm(`Supprimer définitivement « ${m.name} » et ses fichiers ? Les invitations déjà achetées avec ce modèle ne s'afficheront plus.`)) return;
    await act(
      m,
      async () => {
        const res = await fetch(`/api/admin/custom-models?slug=${encodeURIComponent(m.slug)}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Suppression impossible.");
      },
      `« ${m.name} » est supprimé.`
    );
  };

  const shown = models.filter((m) => {
    if (kindFilter !== "Tous" && m.invitation_type !== kindFilter) return false;
    if (eventFilter !== "Tous" && !m.event_types.includes(eventFilter)) return false;
    if (searchQuery.trim()) {
      return modelMatchesQuery(searchQuery, {
        slug: m.slug,
        name: m.name,
        events: m.event_types,
        kind: m.invitation_type,
      });
    }
    return true;
  });
  const editing = models.find((m) => m.slug === editingSlug) ?? null;
  const classifying = models.find((m) => m.slug === classifyingSlug) ?? null;
  const renaming = models.find((m) => m.slug === renamingSlug) ?? null;
  const pricing = models.find((m) => m.slug === pricingSlug) ?? null;

  return (
    <section className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl text-gray-900">
            Modèles importés <span className="text-sm text-gray-400">· {shown.length}</span>
          </h2>
          <p className="text-sm text-gray-500">Vos modèles en ZIP ou HTML, rendus modifiables. Ils restent en préparation jusqu&apos;à leur publication.</p>
        </div>
        <button
          type="button"
          onClick={() => setImporting(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2b2118] text-[#f5eee1] px-5 py-3 text-sm font-semibold"
        >
          <UploadCloud size={17} /> Importer un modèle (ZIP ou HTML)
        </button>
      </div>

      {loading ? (
        <div className="py-8 flex justify-center text-gray-400">
          <Loader2 className="animate-spin" />
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-gray-200 bg-white px-6 py-10 text-center">
          <FileArchive size={28} className="mx-auto text-gray-300" />
          <p className="text-sm text-gray-500 mt-2">{models.length ? "Aucun modèle importé pour ce filtre." : "Aucun modèle importé pour le moment."}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {shown.map((m) => {
            const cid = customModelId(m.slug);
            const customPrice = getCustomModelPrice(modelPrices, cid);
            const effectivePrice = resolveModelPrice(cid, m.invitation_type, modelPrices);
            return (
            <ModelCard
              key={m.slug}
              name={m.name}
              cover={m.cover_url}
              status={status(m)}
              presence={m.status === "published" ? "online" : m.status === "hidden" ? "hidden" : "draft"}
              kind={m.invitation_type}
              events={m.event_types}
              priceFcfa={effectivePrice}
              isCustomPrice={customPrice !== null}
              info="Éditeur complet · publié partout sur le site"
              busy={busy === m.slug}
              viewUrl={customModelUrl(m)}
              onOpen={async () => {
                onNotice(null);
                setBusy(m.slug);
                try {
                  const full = await fetchCustomModel(supabase, m.slug);
                  setEditingModel(full || m);
                } finally {
                  setBusy(null);
                }
              }}
              onRename={() => setRenamingSlug(m.slug)}
              onClassify={() => setClassifyingSlug(m.slug)}
              onCover={() => setCoverSlug(m.slug)}
              onPrice={() => setPricingSlug(m.slug)}
              onPublish={() => act(m, () => publish(m), `« ${m.name} » est publié sur le site.`)}
              onShow={() => act(m, () => updateCustomModel(m.slug, { status: "published" }), `« ${m.name} » est de retour sur le site.`)}
              onHide={() => {
                if (!confirm(`Retirer « ${m.name} » du site ? Les invitations déjà achetées restent intactes.`)) return;
                act(m, () => updateCustomModel(m.slug, { status: "hidden" }), `« ${m.name} » est retiré du site.`);
              }}
              onDelete={() => remove(m)}
              extra={[
                {
                  label: "Supprimer le son",
                  icon: <VolumeX size={14} className="text-red-500" />,
                  title: "Supprimer tout son ou musique de ce modèle",
                  onClick: async () => {
                    if (!confirm(`Supprimer le son d'origine de « ${m.name} » ?\n\nLe modèle sera mis à jour sans musique ni son sur l'ensemble du site.`)) return;
                    await act(
                      m,
                      () => removeModelSoundAction(`custom-${m.slug}`),
                      `Le son d'origine de « ${m.name} » a été supprimé. Le modèle est désormais silencieux.`
                    );
                  },
                },
              ]}
            />
            );
          })}
        </div>
      )}

      {importing && (
        <ImportModelModal
          onClose={() => setImporting(false)}
          onImported={async (slug) => {
            setImporting(false);
            await load();
            await onReload?.();
            onNotice({ ok: true, text: "Modèle importé. Ajustez-le dans le studio, puis publiez-le." });
            setBusy(slug);
            try {
              const full = await fetchCustomModel(supabase, slug);
              setEditingModel(full);
            } finally {
              setBusy(null);
            }
          }}
        />
      )}

      {editingModel && (
        <AdminModelStudio
          model={editingModel}
          onClose={() => setEditingModel(null)}
          onSave={async (patch) => {
            await updateCustomModel(editingModel.slug, patch);
            await load();
            await onReload?.();
          }}
          onPublish={async (patch) => {
            await publish(editingModel, patch);
            await load();
            await onReload?.();
          }}
        />
      )}

      {(() => {
        const m = models.find((x) => x.slug === coverSlug);
        if (!m) return null;
        return (
          <CoverModal
            modelName={m.name}
            current={m.cover_url ?? ""}
            onClose={() => setCoverSlug(null)}
            onSave={async (url) => {
              await updateCustomModel(m.slug, { cover_url: url || null });
              setCoverSlug(null);
              onNotice({ ok: true, text: `La photo de couverture de « ${m.name} » est à jour sur le site.` });
              await load();
              await onReload?.();
            }}
          />
        );
      })()}

      {renaming && (
        <RenameModelModal
          modelName={renaming.name}
          originalName={BUILTIN_CUSTOM_MODELS.find((b) => b.slug === renaming.slug)?.name}
          modelImage={renaming.cover_url}
          suggestions={suggestModelNames({ key: renaming.slug, name: renaming.name, kind: renaming.invitation_type, events: renaming.event_types })}
          onClose={() => setRenamingSlug(null)}
          onSave={async (newName) => {
            await updateCustomModel(renaming.slug, { name: newName });
            setRenamingSlug(null);
            onNotice({ ok: true, text: `Le modèle s'appelle désormais « ${newName} » sur l'ensemble du site.` });
            // Rechargement forcé (sans le cache de 5 s) et avertissement des autres onglets ouverts
            broadcastChange("models");
            await load(true);
            await onReload?.();
          }}
        />
      )}

      {classifying && (
        <ClassifyModal
          modelName={classifying.name}
          initial={{ type: classifying.invitation_type, events: classifying.event_types }}
          onClose={() => setClassifyingSlug(null)}
          onSave={async (c) => {
            await updateCustomModel(classifying.slug, { invitation_type: c.type, event_types: c.events });
            setClassifyingSlug(null);
            onNotice({ ok: true, text: `« ${classifying.name} » est classé.` });
            await load();
            await onReload?.();
          }}
        />
      )}

      {pricing && (
        <PriceModelModal
          modelName={pricing.name}
          modelImage={pricing.cover_url}
          kind={pricing.invitation_type}
          currentCustomPrice={getCustomModelPrice(modelPrices, customModelId(pricing.slug))}
          onClose={() => setPricingSlug(null)}
          onSave={async (priceFcfa) => {
            await saveModelPriceAction(customModelId(pricing.slug), priceFcfa);
            setPricingSlug(null);
            onNotice({
              ok: true,
              text:
                priceFcfa !== null
                  ? `Tarif de « ${pricing.name} » mis à jour : ${priceFcfa.toLocaleString("fr-FR")} FCFA.`
                  : `Tarif de « ${pricing.name} » rétabli au barème par défaut.`,
            });
            broadcastChange("models");
            await onReload?.();
          }}
        />
      )}
    </section>
  );
}
