"use client";

import { useMemo, useState } from "react";
import { LayoutList, Loader2, Music, Upload } from "lucide-react";
import StudioShell from "../StudioShell";
import StudioSectionCard from "../StudioSectionCard";
import { AudioField, PhotoField, inputCls } from "@/components/invitations/velours/VeloursStudio";
import { modelAssetUrl, uploadModelFiles } from "@/lib/customModelImport";
import { ColorChoice, colorLabel } from "@/components/studio/ColorChoice";
import {
  HIDDEN_KEY,
  MUSIC,
  RUBRIQUES_KEY,
  addedRubriques,
  customModelUrl,
  hiddenSections,
  type CustomField,
  type CustomModelRow,
  type CustomValues,
} from "@/lib/customModels";

interface Props {
  model: Pick<CustomModelRow, "slug" | "entry" | "name">;
  fields: CustomField[];
  values: CustomValues;
  onChange: (values: CustomValues) => void;
  /** Admin : renommer les éléments */
  admin?: boolean;
  onFieldsChange?: (fields: CustomField[]) => void;
  /** Carte statique : pas de musique */
  isStatic?: boolean;
  /** Menu « Musique » dans la liste (le studio admin a son propre onglet) */
  musicMenu?: boolean;
  onViewFullScreen?: () => void;
}

/** Libellé sans code couleur : « Couleur #f3cfd6 » → « Couleur Rose poudré » */
const readableLabel = (label: string) => label.replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, (h) => colorLabel(h) || h);

const SECTION_HINTS: [RegExp, string][] = [
  [/programme|déroulement|deroulement|planning/i, "Programme"],
  [/rsvp|confirmez|répondre|repondre|serez-vous/i, "Réponse des invités"],
  [/dress ?code|tenue/i, "Code vestimentaire"],
  [/compte à rebours|jours?\s+heures?/i, "Compte à rebours"],
  [/notre histoire|rencontre/i, "Notre histoire"],
  [/cadeau|cagnotte/i, "Cadeaux"],
  [/itinéraire|itineraire|adresse|lieu/i, "Lieu"],
];

/**
 * Nom d'une rubrique dans le studio : son titre s'il en a un, sinon sa nature (programme, lieu…)
 * ou son premier texte, jamais « Rubrique 3 » / « Section 3 ».
 */
function sectionLabel(list: CustomField[], sec: number, count: number) {
  const t = (list[0]?.sectionTitle ?? "").trim();
  if (t && !/^(section|rubrique)\s*\d+$/i.test(t)) return t;
  const texts = list.filter((f) => f.type === "text").map((f) => f.original || "").join(" ");
  for (const [re, name] of SECTION_HINTS) if (re.test(texts)) return name;
  if (sec === 1) return "Ouverture";
  if (list.some((f) => f.type === "color")) return "Couleurs";
  if (list.every((f) => f.type === "image" || f.type === "video")) return "Photos et vidéos";
  const first = list.find((f) => f.type === "text")?.original?.replace(/\s+/g, " ").trim();
  if (first) return `« ${first.length > 28 ? `${first.slice(0, 27).trim()}…` : first} »`;
  return sec === count ? "Mot de la fin" : "Textes";
}

/** Bloc musique : musique d'ambiance (banque de sons) + musiques présentes dans le modèle */
export function CustomMusicFields({
  model,
  fields,
  values,
  onChange,
}: {
  model: Pick<CustomModelRow, "slug" | "entry">;
  fields: CustomField[];
  values: CustomValues;
  onChange: (v: CustomValues) => void;
}) {
  const asset = (src: string) => (src ? modelAssetUrl(model.slug, model.entry, src) : src);
  return (
    <div className="space-y-4">
      <AudioField
        label="Audio d'ambiance de l'invitation"
        value={{
          url: values[MUSIC.url] ?? "",
          title: values[MUSIC.title] ?? "",
          start: Number(values[MUSIC.start]) || 0,
          end: Number(values[MUSIC.end]) || 0,
        }}
        onChange={(a) => onChange({ ...values, [MUSIC.url]: a.url, [MUSIC.title]: a.title, [MUSIC.start]: String(a.start), [MUSIC.end]: String(a.end) })}
      />
      {fields
        .filter((f) => f.type === "audio")
        .map((f) => (
          <AudioField
            key={f.id}
            label={f.label}
            value={{
              url: asset(values[f.id] ?? ""),
              title: values[`${f.id}__title`] ?? "",
              start: Number(values[`${f.id}__start`]) || 0,
              end: Number(values[`${f.id}__end`]) || 0,
            }}
            onChange={(a) =>
              onChange({
                ...values,
                [f.id]: a.url,
                [`${f.id}__title`]: a.title,
                [`${f.id}__start`]: String(a.start),
                [`${f.id}__end`]: String(a.end),
              })
            }
          />
        ))}
    </div>
  );
}

/** Vidéo du modèle : lien d'une vidéo MP4 ; l'admin peut aussi en importer une dans le dossier du modèle. */
function VideoField({ slug, admin, value, preview, onChange }: { slug: string; admin: boolean; value: string; preview: string; onChange: (v: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const path = `media/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "-")}`;
      await uploadModelFiles(slug, [{ path, blob: file }]);
      onChange(path);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import impossible.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      {preview && <video src={preview} muted playsInline controls className="w-full max-h-56 rounded-xl bg-black object-contain" />}
      <input
        className={inputCls}
        inputMode="url"
        value={value}
        placeholder="Lien d'une vidéo MP4 (https://…)"
        onChange={(e) => onChange(e.target.value)}
      />
      {admin && (
        <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-dashed border-[#b8924a]/60 text-xs font-semibold text-[#8f6f33] cursor-pointer">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {busy ? "Import en cours…" : "Importer une vidéo (MP4)"}
          <input type="file" accept="video/mp4,video/webm,.mp4,.webm" className="hidden" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
        </label>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

/**
 * Studio d'un modèle importé, dans le même cadre que les studios des modèles Evenium (StudioShell) :
 * mêmes menus, mêmes étapes, même gestion des rubriques (supprimer, rétablir, ajouter).
 */
export default function CustomSectionsEditor({ model, fields, values, onChange, admin, onFieldsChange, isStatic, musicMenu = true, onViewFullScreen }: Props) {
  const editable = useMemo(() => fields.filter((f) => f.type !== "audio"), [fields]);
  const audios = useMemo(() => fields.filter((f) => f.type === "audio"), [fields]);
  const hidden = hiddenSections(values);
  const added = addedRubriques(values);

  // Une rubrique de la page = un menu du studio
  const sectionMenus = useMemo(() => {
    const order = [...new Set(editable.map((f) => String(f.section ?? 1)))];
    return order.map((sec) => {
      const list = editable.filter((f) => String(f.section ?? 1) === sec);
      return { section: sec, label: sectionLabel(list, Number(sec), order.length), fields: list };
    });
  }, [editable]);
  const showMusic = musicMenu && !isStatic;

  const [active, setActive] = useState<string>(sectionMenus[0] ? `s${sectionMenus[0].section}` : "all");
  const set = (id: string, v: string) => onChange({ ...values, [id]: v });
  const patchField = (id: string, patch: Partial<CustomField>) => onFieldsChange?.(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const asset = (src: string) => (src ? modelAssetUrl(model.slug, model.entry, src) : src);

  const addCustomField = (fieldType: import("@/lib/customModels").CustomFieldType, defaultLabel: string) => {
    const newId = `field_${Date.now()}`;
    const newField: CustomField = {
      id: newId,
      type: fieldType,
      label: defaultLabel,
      original: "",
      clientEditable: true,
      multiline: fieldType === "text" && defaultLabel.toLowerCase().includes("message"),
      section: 1,
      sectionTitle: "Personnalisation",
    };
    onFieldsChange?.([...fields, newField]);
    set(newId, "");
  };

  const renderField = (f: CustomField) => {
    if (!admin && f.clientEditable === false) return null;
    return (
      <div key={f.id} className={`space-y-1.5 ${(f.type !== "text" && f.type !== "link") || f.multiline ? "md:col-span-2" : "col-span-1"}`}>
        {admin ? (
          <div className="flex items-center justify-between gap-2 mb-1">
            <input
              value={f.label}
              onChange={(e) => patchField(f.id, { label: e.target.value })}
              aria-label="Nom de l'élément"
              className="flex-1 bg-transparent text-xs sm:text-sm font-semibold text-gray-800 border-b border-dashed border-gray-300 focus:border-[#b8924a] outline-none py-1"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => patchField(f.id, { clientEditable: f.clientEditable === false ? true : false })}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${
                  f.clientEditable !== false
                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                    : "bg-gray-100 text-gray-500 border-gray-200"
                }`}
                title="Cliquer pour autoriser ou verrouiller la modification par le client"
              >
                {f.clientEditable !== false ? "✓ Éditable client" : "🔒 Fixé admin"}
              </button>
              {f.type === "text" && (
                <button
                  type="button"
                  onClick={() => patchField(f.id, { multiline: !f.multiline })}
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer"
                  title="Bascule simple ligne / paragraphe multi-lignes"
                >
                  {f.multiline ? "¶ Paragraphe" : "— Ligne"}
                </button>
              )}
            </div>
          </div>
        ) : (
          <span className="block text-xs sm:text-sm font-semibold text-gray-800 mb-1">{readableLabel(f.label)}</span>
        )}
      {f.type === "text" &&
        (f.multiline ? (
          <textarea rows={5} className={`${inputCls} min-h-[130px] resize-y`} value={values[f.id] ?? ""} onChange={(e) => set(f.id, e.target.value)} />
        ) : (
          <input className={inputCls} value={values[f.id] ?? ""} onChange={(e) => set(f.id, e.target.value)} />
        ))}
      {f.type === "image" && <PhotoField label="" value={asset(values[f.id] ?? "")} onChange={(v) => set(f.id, v)} />}
      {f.type === "link" && (
        <input
          className={inputCls}
          inputMode="url"
          value={values[f.id] ?? ""}
          placeholder="https://maps.google.com/?q=… · tel:+221… · https://wa.me/221…"
          onChange={(e) => set(f.id, e.target.value)}
        />
      )}
      {f.type === "color" && (
        <ColorChoice value={values[f.id] ?? ""} onChange={(v) => set(f.id, v)} label={f.label} />
      )}
      {f.type === "video" && (
        <VideoField slug={model.slug} admin={!!admin} value={values[f.id] ?? ""} preview={asset(values[f.id] ?? "")} onChange={(v) => set(f.id, v)} />
      )}
      {values[f.id] !== f.original && (
        <button type="button" onClick={() => set(f.id, f.original)} className="text-[11px] font-semibold text-[#8f6f33]">
          Remettre la valeur d&apos;origine
        </button>
      )}
    </div>
  );
};

  const header = (n: number, label: string, desc: string) => (
    <div className="border-b border-gray-100 pb-2.5 sm:pb-3">
      <div className="flex items-center gap-2">
        <span className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 rounded-lg bg-[#7a1a2e]/10 text-[#7a1a2e] flex items-center justify-center font-bold text-xs">{n}</span>
        <h4 className="font-serif text-base sm:text-lg font-bold text-gray-900">{label}</h4>
      </div>
      <p className="text-xs text-gray-500 mt-0.5 sm:mt-1">{desc}</p>
    </div>
  );
  const show = (id: string) => active === id || active === "all";

  return (
    <StudioShell
      title={model.name}
      demoUrl={customModelUrl(model)}
      menus={[
        ...sectionMenus.map((m) => ({ id: `s${m.section}`, label: m.label, icon: LayoutList, badge: m.fields.length, muted: hidden.includes(m.section) })),
        ...(showMusic ? [{ id: "music", label: "Audio", icon: Music }] : []),
      ]}
      active={active}
      onActive={setActive}
      onViewFullScreen={onViewFullScreen}
      sections={{
        defs: sectionMenus.map((m) => ({ key: m.section, label: m.label })),
        state: { hidden, rubriques: added },
        onChange: (st) => onChange({ ...values, [HIDDEN_KEY]: JSON.stringify(st.hidden), [RUBRIQUES_KEY]: JSON.stringify(st.rubriques) }),
      }}
    >
      {admin && (
        <div className="p-3 sm:p-4 bg-amber-50/70 rounded-2xl border border-amber-200/80 mb-4 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <p className="text-xs font-bold text-[#8f6f33] uppercase tracking-wider flex items-center gap-1.5">
                <span>⚙️ Configuration des Champs Éditables</span>
              </p>
              <p className="text-[11px] text-gray-600">
                Activez ou verrouillez ce que le client pourra modifier, ou ajoutez un champ personnalisé :
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => addCustomField("text", "Destinataire")}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-white border border-amber-300 text-gray-800 hover:bg-amber-100/60 cursor-pointer"
              >
                + Destinataire
              </button>
              <button
                type="button"
                onClick={() => addCustomField("text", "Expéditeur")}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-white border border-amber-300 text-gray-800 hover:bg-amber-100/60 cursor-pointer"
              >
                + Expéditeur
              </button>
              <button
                type="button"
                onClick={() => addCustomField("text", "Message d'émotion")}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-white border border-amber-300 text-gray-800 hover:bg-amber-100/60 cursor-pointer"
              >
                + Message
              </button>
              <button
                type="button"
                onClick={() => addCustomField("text", "Rendez-vous secret")}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-white border border-amber-300 text-gray-800 hover:bg-amber-100/60 cursor-pointer"
              >
                + Rendez-vous
              </button>
              <button
                type="button"
                onClick={() => addCustomField("image", "Photo personnalisée")}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-white border border-amber-300 text-gray-800 hover:bg-amber-100/60 cursor-pointer"
              >
                + Photo
              </button>
            </div>
          </div>
        </div>
      )}
      {sectionMenus.length === 0 && !showMusic && <p className="text-sm text-gray-500 text-center py-10">Aucun élément modifiable dans ce modèle.</p>}
      {sectionMenus.map((m, i) =>
        show(`s${m.section}`) ? (
          <StudioSectionCard
            key={m.section}
            num={i + 1}
            icon={LayoutList}
            title={m.label}
            desc={`${m.fields.length} élément(s) à personnaliser dans cette rubrique`}
            isHidden={hidden.includes(m.section)}
            onToggleHide={() => {
              const next = hidden.includes(m.section) ? hidden.filter((k) => k !== m.section) : [...hidden, m.section];
              onChange({ ...values, [HIDDEN_KEY]: JSON.stringify(next) });
            }}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">{m.fields.map(renderField)}</div>
          </StudioSectionCard>
        ) : null
      )}
      {showMusic && show("music") && (
        <StudioSectionCard
          num={sectionMenus.length + 1}
          icon={Music}
          title="Audio d'ambiance"
          desc="Audio joué à l'ouverture de l'invitation : banque audio Evenium ou votre propre fichier"
        >
          <CustomMusicFields model={model} fields={audios} values={values} onChange={onChange} />
        </StudioSectionCard>
      )}
    </StudioShell>
  );
}
