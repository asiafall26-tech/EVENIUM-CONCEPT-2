"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, BookUser, ClipboardPaste, FileUp, Loader2, Search, Smartphone, X } from "lucide-react";
import type { CountryCode } from "libphonenumber-js";
import { checkPhone, countryOptions, DEFAULT_COUNTRY, toE164 } from "@/lib/phone";
import { importGuestsAction } from "@/app/actions/guestsImport";

interface Raw { name: string; phone: string }
interface Props {
  isOpen: boolean;
  onClose: () => void;
  eventId: string;
  /** Numéros déjà dans la liste des invités (doublons signalés) */
  existingPhones: (string | null | undefined)[];
  onImported: (count: number) => void;
}

/* ---------- lecture des sources ---------- */
/** Fichier de contacts .vcf (iPhone, iCloud, Google, Android) : un contact = un nom + son numéro principal */
function parseVcf(text: string): Raw[] {
  const out: Raw[] = [];
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  unfolded.split(/BEGIN:VCARD/i).slice(1).forEach((card) => {
    const lines = card.split(/\r?\n/);
    const fn = lines.find((l) => /^FN[;:]/i.test(l));
    const n = lines.find((l) => /^N[;:]/i.test(l));
    let name = fn ? fn.slice(fn.indexOf(":") + 1).trim() : "";
    if (!name && n) name = n.slice(n.indexOf(":") + 1).split(";").filter(Boolean).reverse().join(" ").trim();
    const tels = lines.filter((l) => /^(item\d+\.)?TEL[;:]/i.test(l));
    const tel = tels.find((l) => /CELL|MOBILE|iPhone/i.test(l)) || tels[0];
    const phone = tel ? tel.slice(tel.lastIndexOf(":") + 1).replace(/^tel:/i, "").trim() : "";
    if (name || phone) out.push({ name: name.replace(/\\,/g, ",").replace(/\\;/g, ";"), phone });
  });
  return out;
}
function splitCsvLine(line: string, sep: string) {
  const res: string[] = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === sep && !q) { res.push(cur); cur = ""; }
    else cur += c;
  }
  res.push(cur);
  return res.map((x) => x.trim());
}
/** Export .csv (Google Contacts, Outlook…) : colonnes de nom et de téléphone repérées par leur titre */
function parseCsv(text: string): Raw[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ";" : ",";
  const head = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase());
  const idx = (re: RegExp) => head.findIndex((h) => re.test(h));
  const iName = idx(/^(name|nom|full ?name|nom complet|display name)$/);
  const iFirst = idx(/^(given name|first name|prénom|prenom)$/);
  const iLast = idx(/^(family name|last name|nom de famille)$/);
  const iPhone = [idx(/phone 1 - value|mobile|portable|cell/), idx(/phone|téléphone|telephone|tel/)].find((i) => i >= 0) ?? -1;
  if (iPhone < 0) return [];
  return lines.slice(1).map((l) => {
    const c = splitCsvLine(l, sep);
    const name = (iName >= 0 ? c[iName] : [c[iFirst] || "", c[iLast] || ""].join(" ")).trim();
    return { name, phone: (c[iPhone] || "").split(":::")[0].trim() };
  }).filter((r) => r.name || r.phone);
}
/** Liste collée : « Nom – 77 123 45 67 », « Nom, +221… », une personne par ligne */
function parsePaste(text: string): Raw[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/(\+?\d[\d\s().-]{6,}\d)/);
    const phone = m ? m[1] : "";
    const name = (m ? l.replace(m[1], "") : l).replace(/[–—\-,;:|\t]+/g, " ").replace(/\s+/g, " ").trim();
    return { name, phone };
  });
}

const GROUPS = ["Famille", "Amis", "Collègues", "VIP", "Autre"];

/** Ajouter ses contacts : répertoire (Android), fichier .vcf / .csv (iPhone, ordinateur) ou liste collée, puis on coche. */
export default function ContactsImportModal({ isOpen, onClose, eventId, existingPhones, onImported }: Props) {
  const [step, setStep] = useState<"source" | "pick">("source");
  const [rows, setRows] = useState<(Raw & { id: number })[]>([]);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [country, setCountry] = useState<CountryCode>(DEFAULT_COUNTRY);
  const [group, setGroup] = useState("Famille");
  const [query, setQuery] = useState("");
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [canPick, setCanPick] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanPick(typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window);
    setIsIos(/iPhone|iPad|iPod/i.test(navigator.userAgent));
    setStep("source"); setRows([]); setChecked(new Set()); setPaste(""); setError(""); setQuery("");
  }, [isOpen]);

  const existing = useMemo(() => new Set(existingPhones.map((p) => toE164(p)).filter(Boolean)), [existingPhones]);
  const enriched = useMemo(() => {
    const seen = new Map<string, number>();
    return rows.map((r) => {
      const c = checkPhone(r.phone, country);
      const dupList = !!c.e164 && seen.has(c.e164);
      if (c.e164 && !seen.has(c.e164)) seen.set(c.e164, r.id);
      return { ...r, check: c, already: !!c.e164 && existing.has(c.e164), dupList };
    });
  }, [rows, country, existing]);

  const load = (list: Raw[]) => {
    if (!list.length) { setError("Aucun contact trouvé. Vérifiez le fichier ou le format de la liste."); return; }
    const withId = list.map((r, i) => ({ ...r, id: i }));
    setRows(withId);
    // cochés d'office : numéros valides, ni déjà invités, ni en double
    const ok = new Set<number>();
    const seen = new Set<string>();
    withId.forEach((r) => { const c = checkPhone(r.phone, country); if (c.valid && !existing.has(c.e164) && !seen.has(c.e164)) { ok.add(r.id); seen.add(c.e164); } });
    setChecked(ok);
    setError("");
    setStep("pick");
  };

  const fromPhoneBook = async () => {
    try {
      const nav = navigator as Navigator & { contacts: { select: (p: string[], o: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> } };
      const picked = await nav.contacts.select(["name", "tel"], { multiple: true });
      load(picked.map((c) => ({ name: (c.name && c.name[0]) || "", phone: (c.tel && c.tel[0]) || "" })));
    } catch {
      setError("Le répertoire n'a pas pu s'ouvrir. Essayez avec un fichier ou une liste.");
    }
  };
  const fromFile = async (f: File) => {
    const text = await f.text();
    load(/\.vcf$/i.test(f.name) || /BEGIN:VCARD/i.test(text) ? parseVcf(text) : parseCsv(text));
  };

  const shown = enriched.filter((r) => !query.trim() || (r.name + " " + r.phone).toLowerCase().includes(query.trim().toLowerCase()));
  const selectable = (r: (typeof enriched)[number]) => r.check.valid && !r.already;
  const toggle = (id: number) => setChecked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selectedRows = enriched.filter((r) => checked.has(r.id) && selectable(r));

  const doImport = async () => {
    if (!selectedRows.length) return;
    setBusy(true); setError("");
    const res = await importGuestsAction(eventId, selectedRows.map((r) => ({ fullName: r.name || r.check.pretty, telephone: r.check.e164, groupe: group })));
    setBusy(false);
    if (!res.success) { setError(res.error || "Import impossible."); return; }
    onImported(res.count || selectedRows.length);
    onClose();
  };

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
          <h2 className="font-serif text-xl sm:text-2xl text-gray-900">{step === "source" ? "Ajouter mes contacts" : "Cochez les invités"}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 flex items-center justify-center"><X size={18} /></button>
        </div>

        {step === "source" ? (
          <div className="p-5 space-y-3 overflow-y-auto">
            {canPick && (
              <button type="button" onClick={fromPhoneBook} className="w-full flex items-center gap-3 p-4 rounded-2xl bg-black text-white text-left">
                <BookUser size={22} className="text-[#f0d999] shrink-0" />
                <span><b className="block">Choisir dans mon répertoire</b><span className="text-xs text-white/70">Les contacts du téléphone s&apos;ouvrent : cochez, validez.</span></span>
              </button>
            )}
            <button type="button" onClick={() => fileRef.current?.click()} className="w-full flex items-center gap-3 p-4 rounded-2xl border border-gray-200 hover:border-[#b8924a]/60 text-left">
              <FileUp size={22} className="text-[#b8924a] shrink-0" />
              <span><b className="block text-gray-900">Importer un fichier de contacts</b><span className="text-xs text-gray-500">Fichier .vcf (iPhone, iCloud, Android) ou .csv (Google Contacts, Outlook).</span></span>
            </button>
            <input ref={fileRef} type="file" accept=".vcf,.csv,text/vcard,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) fromFile(f); e.target.value = ""; }} />
            {(isIos || !canPick) && (
              <details className="rounded-2xl bg-[#fbf7f0] border border-[#b8924a]/25 p-3 text-xs text-gray-700">
                <summary className="cursor-pointer font-semibold text-[#8f6f33] flex items-center gap-1.5"><Smartphone size={14} /> Sur iPhone, comment obtenir le fichier ?</summary>
                <ol className="list-decimal pl-5 mt-2 space-y-1">
                  <li>Ouvrez l&apos;app <b>Contacts</b>, touchez <b>Listes</b> en haut à gauche.</li>
                  <li>Gardez le doigt sur <b>Tous les contacts</b> (ou une liste), puis <b>Exporter</b>.</li>
                  <li>Enregistrez le fichier .vcf dans <b>Fichiers</b>, puis importez-le ici.</li>
                </ol>
                <p className="mt-2 text-gray-500">Sur ordinateur : icloud.com/contacts ou contacts.google.com › Exporter.</p>
              </details>
            )}
            <div className="rounded-2xl border border-gray-200 p-3 space-y-2">
              <p className="text-sm font-semibold text-gray-900 flex items-center gap-1.5"><ClipboardPaste size={15} className="text-[#b8924a]" /> Ou collez une liste</p>
              <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={4} placeholder={"Awa Diop - 77 123 45 67\nMoussa Ndiaye, +33 6 12 34 56 78"} className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#b8924a]" />
              <button type="button" disabled={!paste.trim()} onClick={() => load(parsePaste(paste))} className="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-semibold disabled:opacity-40">Continuer</button>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
        ) : (
          <>
            <div className="px-5 py-3 space-y-2.5 border-b border-gray-100">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-semibold text-gray-600">Pays des numéros sans indicatif
                  <select value={country} onChange={(e) => setCountry(e.target.value as CountryCode)} className="mt-1 w-full bg-gray-50 border border-gray-200 rounded-lg px-2 py-2 text-sm">
                    {countryOptions().map((c) => <option key={c.code} value={c.code}>{c.name} (+{c.dial})</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-gray-600">Groupe
                  <select value={group} onChange={(e) => setGroup(e.target.value)} className="mt-1 w-full bg-gray-50 border border-gray-200 rounded-lg px-2 py-2 text-sm">
                    {GROUPS.map((g) => <option key={g}>{g}</option>)}
                  </select>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher" className="w-full pl-8 pr-3 py-2 rounded-lg bg-gray-50 border border-gray-200 text-sm outline-none" />
                </div>
                <button type="button" onClick={() => setChecked(new Set(shown.filter(selectable).map((r) => r.id).concat([...checked])))} className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold">Tout cocher</button>
                <button type="button" onClick={() => setChecked(new Set())} className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold">Aucun</button>
              </div>
            </div>
            <ul className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {shown.map((r) => {
                const ok = selectable(r);
                return (
                  <li key={r.id}>
                    <label className={`flex items-center gap-3 px-5 py-3 ${ok ? "cursor-pointer hover:bg-gray-50" : "opacity-60"}`}>
                      <input type="checkbox" disabled={!ok} checked={ok && checked.has(r.id)} onChange={() => toggle(r.id)} className="w-5 h-5 accent-[#7d5f27] shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-gray-900 truncate">{r.name || "Sans nom"}</span>
                        <span className={`block text-xs ${r.check.valid ? "text-gray-500" : "text-red-600"}`}>{r.check.valid ? r.check.pretty : `${r.phone || "Pas de numéro"} · numéro invalide`}</span>
                      </span>
                      {r.already && <span className="text-[10px] font-bold uppercase text-[#8f6f33] bg-[#fbf7f0] px-2 py-1 rounded-full shrink-0">Déjà invité</span>}
                      {!r.already && r.dupList && <span className="text-[10px] font-bold uppercase text-amber-700 bg-amber-50 px-2 py-1 rounded-full shrink-0 flex items-center gap-1"><AlertTriangle size={11} /> Doublon</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="px-5 py-3 border-t border-gray-100 space-y-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={() => setStep("source")} className="px-4 py-3 rounded-xl border border-gray-200 text-sm font-semibold">Retour</button>
                <button type="button" disabled={!selectedRows.length || busy} onClick={doImport} className="flex-1 py-3 rounded-xl bg-black text-[#f0d999] text-sm font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2">
                  {busy && <Loader2 size={15} className="animate-spin" />}
                  Importer {selectedRows.length} invité{selectedRows.length > 1 ? "s" : ""}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
