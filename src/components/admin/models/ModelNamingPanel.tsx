"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, Loader2, RotateCcw, Search, Sparkles, Wand2, X } from "lucide-react";
import type { InvitationKind } from "@/lib/modelDefaults";
import { checkModelName, invitationTypeLabel, NAME_MAX, suggestModelNames } from "@/lib/modelNaming";

/** Un modèle à nommer : importé (slug) ou modèle du site (id) */
export interface NamingItem {
  source: "custom" | "site";
  /** slug (modèle importé) ou id (modèle du site) */
  key: string;
  name: string;
  /** Nom d'origine, pour revenir en arrière */
  original?: string;
  cover: string | null;
  kind: InvitationKind;
  events: string[];
  hidden: boolean;
}

interface Props {
  items: NamingItem[];
  /** Enregistre un nom ; lève une erreur en cas d'échec */
  onSave: (item: NamingItem, name: string) => Promise<void>;
  onDone: (text: string, ok: boolean) => void;
}

const KIND_LABEL: Record<InvitationKind, string> = {
  animée: "Animée",
  carte: "Carte",
  voeu: "Vœux",
  mot_doux: "Mot doux",
  couple: "Couple",
};

type Filter = "tous" | "revoir" | "modifies";

/** Système de nommage : propositions de noms courts pour chaque modèle, contrôle et enregistrement groupé. */
export default function ModelNamingPanel({ items, onSave, onDone }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("tous");
  const [withHidden, setWithHidden] = useState(false);
  const [saving, setSaving] = useState(false);

  const id = (it: NamingItem) => `${it.source}:${it.key}`;
  const valueOf = (it: NamingItem) => drafts[id(it)] ?? it.name;
  const typeOf = (it: NamingItem) => invitationTypeLabel(it.kind, it.events);
  const changed = (it: NamingItem) => drafts[id(it)] !== undefined && drafts[id(it)].trim() !== it.name.trim();

  const suggestions = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const it of items) map[id(it)] = suggestModelNames({ key: it.key, name: it.original || it.name, kind: it.kind, events: it.events });
    return map;
  }, [items]);

  // Contrôle de chaque nom, en tenant compte des noms choisis pour les autres modèles (doublons)
  const issuesOf = useMemo(() => {
    // Doublons : seuls les modèles en ligne comptent (un modèle retiré peut garder un nom réutilisé)
    const names = items.filter((it) => !it.hidden).map((it) => ({ k: id(it), v: valueOf(it) }));
    return (it: NamingItem) => checkModelName(valueOf(it), names.filter((n) => n.k !== id(it)).map((n) => n.v), typeOf(it));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, drafts]);

  const pool = items.filter((it) => withHidden || !it.hidden);
  const shown = pool.filter((it) => {
    if (filter === "revoir" && !checkModelName(it.name, [], typeOf(it)).length) return false;
    if (filter === "modifies" && !changed(it)) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [it.name, it.key, it.original || "", ...it.events].some((s) => s.toLowerCase().includes(q));
  });
  const toReview = pool.filter((it) => checkModelName(it.name, [], typeOf(it)).length).length;
  const dirty = items.filter(changed);
  const blocked = dirty.filter((it) => issuesOf(it).some((i) => i.level === "error"));

  const set = (it: NamingItem, v: string) => setDrafts((d) => ({ ...d, [id(it)]: v }));

  /** Remplit chaque modèle à revoir avec sa première proposition libre (sans doublon) */
  const proposeAll = () => {
    const taken = new Set(pool.map((it) => valueOf(it).trim().toLowerCase()));
    const next = { ...drafts };
    for (const it of pool) {
      if (!checkModelName(it.name, [], typeOf(it)).length || changed(it)) continue;
      const pick = suggestions[id(it)].find((s) => !taken.has(s.toLowerCase()));
      if (pick) {
        next[id(it)] = pick;
        taken.add(pick.toLowerCase());
      }
    }
    setDrafts(next);
    setFilter("modifies");
  };

  const saveAll = async () => {
    if (!dirty.length || blocked.length) return;
    setSaving(true);
    let ok = 0;
    const failed: string[] = [];
    for (const it of dirty) {
      try {
        await onSave(it, valueOf(it).trim());
        ok++;
      } catch {
        failed.push(it.name);
      }
    }
    setSaving(false);
    setDrafts((d) => {
      const n = { ...d };
      for (const it of dirty) if (!failed.includes(it.name)) delete n[id(it)];
      return n;
    });
    onDone(
      failed.length
        ? `${ok} nom(s) enregistré(s). Échec pour : ${failed.join(", ")}.`
        : `${ok} nom(s) enregistré(s) : ils sont à jour sur le site.`,
      !failed.length,
    );
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#fbf7f0] border border-[#b8924a]/25 flex items-center justify-center shrink-0">
            <Sparkles size={18} className="text-[#b8924a]" />
          </div>
          <div className="text-sm text-gray-600">
            <p className="font-semibold text-gray-900">Des noms courts et esthétiques</p>
            <p>
              Le type d&apos;invitation en tête, puis un nom court : <strong>« Mariage · La Porte Dorée »</strong>, « Baptême · Clair de Lune »,
              « Vœux · Cristal ». {NAME_MAX} caractères au plus, sans prénoms ni « V1 / V2 ». Touchez une proposition pour l&apos;essayer, puis enregistrez.
            </p>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un modèle…"
              className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30 focus:border-[#b8924a]"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700" aria-label="Effacer la recherche">
                <X size={15} />
              </button>
            )}
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {([
              ["tous", `Tous (${pool.length})`],
              ["revoir", `À revoir (${toReview})`],
              ["modifies", `Modifiés (${dirty.length})`],
            ] as [Filter, string][]).map(([f, label]) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  filter === f ? "bg-[#2b2118] text-[#f5eee1] border-[#2b2118]" : "border-gray-200 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-600 shrink-0 cursor-pointer select-none">
            <input type="checkbox" checked={withHidden} onChange={(e) => setWithHidden(e.target.checked)} className="accent-[#b8924a]" />
            Inclure les modèles retirés
          </label>
          <button
            type="button"
            onClick={proposeAll}
            disabled={!toReview}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#b8924a]/40 bg-[#fbf7f0] text-[#6f5527] text-xs font-semibold hover:bg-[#f5ecdc] disabled:opacity-50"
          >
            <Wand2 size={14} /> Proposer pour les modèles à revoir
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
          {filter === "revoir" ? "Tous les noms sont déjà courts et propres." : "Aucun modèle pour ce filtre."}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {shown.map((it) => {
            const v = valueOf(it);
            const issues = issuesOf(it);
            const isChanged = changed(it);
            return (
              <div
                key={id(it)}
                className={`rounded-2xl border bg-white p-3.5 flex gap-3.5 transition-colors ${isChanged ? "border-[#b8924a]/60 shadow-sm" : "border-gray-100"}`}
              >
                <div className="relative w-16 h-20 rounded-xl overflow-hidden bg-gray-900 shrink-0 border border-gray-200">
                  {it.cover && (
                    // Couverture du site ou du stockage (modèles importés)
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.cover} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    <span className="px-2 py-0.5 rounded-full bg-[#b8924a] text-white tracking-wider">{typeOf(it)}</span>
                    <span>{KIND_LABEL[it.kind] ?? it.kind}</span>
                    {it.events.slice(0, 2).map((e) => (
                      <span key={e} className="px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500 normal-case tracking-normal">{e}</span>
                    ))}
                    {it.hidden && <span className="px-1.5 py-0.5 rounded-full bg-gray-900 text-white normal-case tracking-normal">Retiré</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={v}
                      maxLength={60}
                      onChange={(e) => set(it, e.target.value)}
                      aria-label={`Nom du modèle ${it.name}`}
                      className={`flex-1 min-w-0 px-3 py-2 rounded-xl border text-sm font-serif font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30 ${
                        issues.some((i) => i.level === "error") ? "border-red-300" : isChanged ? "border-[#b8924a]" : "border-gray-200"
                      }`}
                    />
                    <span className={`text-[11px] tabular-nums shrink-0 ${v.trim().length > NAME_MAX ? "text-amber-600 font-semibold" : "text-gray-400"}`}>
                      {v.trim().length}/{NAME_MAX}
                    </span>
                    {isChanged && (
                      <button type="button" onClick={() => set(it, it.name)} title="Annuler ce changement" className="text-gray-400 hover:text-gray-700 shrink-0">
                        <X size={15} />
                      </button>
                    )}
                  </div>
                  {isChanged && <p className="text-[11px] text-gray-400 truncate">Actuel : {it.name}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions[id(it)].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => set(it, s)}
                        className={`px-2.5 py-1 rounded-full text-xs border transition-all ${
                          v.trim() === s ? "bg-[#2b2118] text-[#f5eee1] border-[#2b2118]" : "border-[#b8924a]/35 text-[#6f5527] bg-[#fbf7f0] hover:bg-[#f3e8d4]"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                    {it.original && it.original !== it.name && v.trim() !== it.original && (
                      <button
                        type="button"
                        onClick={() => set(it, it.original!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border border-gray-200 text-gray-500 hover:bg-gray-50"
                        title="Nom d'origine"
                      >
                        <RotateCcw size={11} /> {it.original}
                      </button>
                    )}
                  </div>
                  {issues.length > 0 && (
                    <ul className="space-y-0.5">
                      {issues.map((i) => (
                        <li key={i.text} className={`flex items-start gap-1.5 text-[11px] ${i.level === "error" ? "text-red-600" : "text-amber-700"}`}>
                          <AlertTriangle size={12} className="mt-px shrink-0" /> {i.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {dirty.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4 pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto rounded-2xl bg-[#2b2118] text-[#f5eee1] shadow-2xl px-4 py-3 flex items-center gap-3 flex-wrap">
            <p className="text-sm flex-1 min-w-[12rem]">
              <strong>{dirty.length}</strong> nom{dirty.length > 1 ? "s" : ""} modifié{dirty.length > 1 ? "s" : ""}
              {blocked.length > 0 && <span className="text-red-300"> · {blocked.length} à corriger avant d&apos;enregistrer</span>}
            </p>
            <button type="button" onClick={() => setDrafts({})} disabled={saving} className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/20 hover:bg-white/10">
              Tout annuler
            </button>
            <button
              type="button"
              onClick={saveAll}
              disabled={saving || blocked.length > 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#d9c08c] text-[#2b2118] text-xs font-bold hover:bg-[#e6cf9f] disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Enregistrer les noms
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
