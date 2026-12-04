"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookUser,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Search,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import type { CountryCode } from "libphonenumber-js";
import { checkPhone, countryOptions, DEFAULT_COUNTRY, toE164 } from "@/lib/phone";
import {
  downloadGuestTemplateExcel,
  formatMsgWithGroup,
  isValidEmail,
  isValidPhone,
  normalizePhoneNumber,
  parseGuestFile,
  type ParsedGuestRow,
} from "@/lib/guestImportUtils";
import { importGuestsAction } from "@/app/actions/guestsImport";
import { createClient } from "@/utils/supabase/client";

type AddMode = "manual" | "contacts" | "excel";

interface RawContact {
  name: string;
  phone: string;
}

export interface AddGuestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventId: string;
  existingGuests: Array<{ telephone?: string | null; email?: string | null }>;
  onAdded: () => void;
  initialMode?: AddMode;
}

const GROUPS = ["Famille", "Amis", "Collègues", "VIP", "Général"];

/* ---------- Parseurs contacts (.vcf, .csv, liste collée) ---------- */
function parseVcf(text: string): RawContact[] {
  const out: RawContact[] = [];
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  unfolded
    .split(/BEGIN:VCARD/i)
    .slice(1)
    .forEach((card) => {
      const lines = card.split(/\r?\n/);
      const fn = lines.find((l) => /^FN[;:]/i.test(l));
      const n = lines.find((l) => /^N[;:]/i.test(l));
      let name = fn ? fn.slice(fn.indexOf(":") + 1).trim() : "";
      if (!name && n) {
        name = n
          .slice(n.indexOf(":") + 1)
          .split(";")
          .filter(Boolean)
          .reverse()
          .join(" ")
          .trim();
      }
      const tels = lines.filter((l) => /^(item\d+\.)?TEL[;:]/i.test(l));
      const tel = tels.find((l) => /CELL|MOBILE|iPhone/i.test(l)) || tels[0];
      const phone = tel ? tel.slice(tel.lastIndexOf(":") + 1).replace(/^tel:/i, "").trim() : "";
      if (name || phone) {
        out.push({ name: name.replace(/\\,/g, ",").replace(/\\;/g, ";"), phone });
      }
    });
  return out;
}

function splitCsvLine(line: string, sep: string) {
  const res: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        q = !q;
      }
    } else if (c === sep && !q) {
      res.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  res.push(cur);
  return res.map((x) => x.trim());
}

function parseContactsCsv(text: string): RawContact[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ";" : ",";
  const head = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase());
  const idx = (re: RegExp) => head.findIndex((h) => re.test(h));
  const iName = idx(/^(name|nom|full ?name|nom complet|display name)$/);
  const iFirst = idx(/^(given name|first name|prénom|prenom)$/);
  const iLast = idx(/^(family name|last name|nom de famille)$/);
  const iPhone = [idx(/phone 1 - value|mobile|portable|cell/), idx(/phone|téléphone|telephone|tel/)].find((i) => i >= 0) ?? -1;
  if (iPhone < 0) return [];
  return lines
    .slice(1)
    .map((l) => {
      const c = splitCsvLine(l, sep);
      const name = (iName >= 0 ? c[iName] : [c[iFirst] || "", c[iLast] || ""].join(" ")).trim();
      return { name, phone: (c[iPhone] || "").split(":::")[0].trim() };
    })
    .filter((r) => r.name || r.phone);
}

function parsePaste(text: string): RawContact[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/(\+?\d[\d\s().-]{6,}\d)/);
      const phone = m ? m[1] : "";
      const name = (m ? l.replace(m[1], "") : l)
        .replace(/[–—\-,;:|\t]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return { name, phone };
    });
}

/**
 * Modale unique d'ajout d'invités :
 * 1. Un invité (saisie rapide)
 * 2. Mes contacts (répertoire, .vcf, .csv ou liste collée)
 * 3. Fichier Excel (modèle + import .xlsx/.csv avec aperçu modifiable)
 */
export default function AddGuestsModal({
  isOpen,
  onClose,
  eventId,
  existingGuests,
  onAdded,
  initialMode = "manual",
}: AddGuestsModalProps) {
  const [mode, setMode] = useState<AddMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // --- Onglet 1 : Un invité ---
  const [manual, setManual] = useState({
    nom: "",
    telephone: "",
    email: "",
    groupe: "Famille",
    statut_rsvp: "Non envoyé",
    nombre_accompagnants: 0,
  });

  // --- Onglet 2 : Mes contacts ---
  const [contactStep, setContactStep] = useState<"source" | "pick">("source");
  const [contactRows, setContactRows] = useState<(RawContact & { id: number })[]>([]);
  const [checkedIds, setCheckedIds] = useState<Set<number>>(new Set());
  const [country, setCountry] = useState<CountryCode>(DEFAULT_COUNTRY);
  const [contactGroup, setContactGroup] = useState("Famille");
  const [contactQuery, setContactQuery] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [canPickPhoneBook, setCanPickPhoneBook] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const contactFileRef = useRef<HTMLInputElement>(null);

  // --- Onglet 3 : Fichier Excel ---
  const [excelRows, setExcelRows] = useState<ParsedGuestRow[]>([]);
  const [excelFileName, setExcelFileName] = useState("");
  const excelFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setBusy(false);
    setError("");
    setManual({ nom: "", telephone: "", email: "", groupe: "Famille", statut_rsvp: "Non envoyé", nombre_accompagnants: 0 });
    setContactStep("source");
    setContactRows([]);
    setCheckedIds(new Set());
    setPasteText("");
    setContactQuery("");
    setExcelRows([]);
    setExcelFileName("");
    setCanPickPhoneBook(typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window);
    setIsIos(typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent));
  }, [isOpen, initialMode]);

  const existingPhonesSet = useMemo(
    () => new Set(existingGuests.map((g) => toE164(g.telephone)).filter(Boolean)),
    [existingGuests]
  );

  // Enrichissement des contacts pour l'onglet 2
  const enrichedContacts = useMemo(() => {
    const seen = new Map<string, number>();
    return contactRows.map((r) => {
      const c = checkPhone(r.phone, country);
      const dupList = !!c.e164 && seen.has(c.e164);
      if (c.e164 && !seen.has(c.e164)) seen.set(c.e164, r.id);
      return { ...r, check: c, already: !!c.e164 && existingPhonesSet.has(c.e164), dupList };
    });
  }, [contactRows, country, existingPhonesSet]);

  const shownContacts = enrichedContacts.filter(
    (r) => !contactQuery.trim() || `${r.name} ${r.phone}`.toLowerCase().includes(contactQuery.trim().toLowerCase())
  );
  const isContactSelectable = (r: (typeof enrichedContacts)[number]) => r.check.valid && !r.already;
  const selectedContacts = enrichedContacts.filter((r) => checkedIds.has(r.id) && isContactSelectable(r));

  const validExcelRows = excelRows.filter((g) => g.isValid);
  const errorExcelRows = excelRows.filter((g) => !g.isValid);

  if (!isOpen) return null;

  /* ---------- Actions Onglet 1 : Un invité ---------- */
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manual.nom.trim()) return;
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const messageField = formatMsgWithGroup(manual.groupe, null);
      const normalizedPhone = manual.telephone.trim() ? toE164(manual.telephone) || normalizePhoneNumber(manual.telephone) : null;
      const { error: insertErr } = await supabase.from("guests").insert([
        {
          event_id: eventId,
          nom: manual.nom.trim(),
          telephone: normalizedPhone,
          email: manual.email.trim() ? manual.email.trim().toLowerCase() : null,
          statut_rsvp: manual.statut_rsvp || "Non envoyé",
          nombre_accompagnants: Number(manual.nombre_accompagnants) || 0,
          message: messageField,
        },
      ]);
      if (insertErr) {
        setError(insertErr.message || "Impossible d'ajouter cet invité.");
        return;
      }
      onAdded();
      onClose();
    } catch (err: any) {
      setError(err?.message || "Erreur lors de l'ajout.");
    } finally {
      setBusy(false);
    }
  };

  /* ---------- Actions Onglet 2 : Mes contacts ---------- */
  const loadContacts = (list: RawContact[]) => {
    if (!list.length) {
      setError("Aucun contact trouvé. Vérifiez le fichier ou le format de la liste.");
      return;
    }
    const withId = list.map((r, i) => ({ ...r, id: i }));
    setContactRows(withId);
    const ok = new Set<number>();
    const seen = new Set<string>();
    withId.forEach((r) => {
      const c = checkPhone(r.phone, country);
      if (c.valid && !existingPhonesSet.has(c.e164) && !seen.has(c.e164)) {
        ok.add(r.id);
        seen.add(c.e164);
      }
    });
    setCheckedIds(ok);
    setError("");
    setContactStep("pick");
  };

  const handlePhoneBook = async () => {
    try {
      const nav = navigator as Navigator & {
        contacts: { select: (p: string[], o: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> };
      };
      const picked = await nav.contacts.select(["name", "tel"], { multiple: true });
      loadContacts(picked.map((c) => ({ name: (c.name && c.name[0]) || "", phone: (c.tel && c.tel[0]) || "" })));
    } catch {
      setError("Le répertoire n'a pas pu s'ouvrir. Essayez avec un fichier ou une liste collée.");
    }
  };

  const handleContactsFile = async (f: File) => {
    const text = await f.text();
    loadContacts(/\.vcf$/i.test(f.name) || /BEGIN:VCARD/i.test(text) ? parseVcf(text) : parseContactsCsv(text));
  };

  const toggleContact = (id: number) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleImportContacts = async () => {
    if (!selectedContacts.length) return;
    setBusy(true);
    setError("");
    const res = await importGuestsAction(
      eventId,
      selectedContacts.map((r) => ({
        fullName: r.name || r.check.pretty,
        telephone: r.check.e164,
        groupe: contactGroup,
      }))
    );
    setBusy(false);
    if (!res.success) {
      setError(res.error || "Import impossible.");
      return;
    }
    onAdded();
    onClose();
  };

  /* ---------- Actions Onglet 3 : Fichier Excel ---------- */
  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const parsed = await parseGuestFile(file, existingGuests);
      if (parsed.length === 0) {
        setError("Aucun invité détecté dans ce fichier. Vérifiez les colonnes (Prénom, Nom, Téléphone, Email).");
      } else {
        setExcelRows(parsed);
        setExcelFileName(file.name);
      }
    } catch (err: any) {
      setError("Erreur lors de la lecture du fichier : " + (err?.message || "Fichier invalide"));
    } finally {
      if (excelFileRef.current) excelFileRef.current.value = "";
    }
  };

  const revalidateExcelRow = (row: ParsedGuestRow): ParsedGuestRow => {
    const errors: string[] = [];
    const normalizedTel = normalizePhoneNumber(row.telephone);
    const cleanEmail = row.email ? row.email.toLowerCase().trim() : "";

    if (!row.prenom.trim() && !row.nom.trim()) errors.push("Prénom ou Nom manquant");
    if (!normalizedTel && !cleanEmail) errors.push("Téléphone ou Email obligatoire");
    if (normalizedTel && !isValidPhone(normalizedTel)) errors.push("Format téléphone invalide");
    if (cleanEmail && !isValidEmail(cleanEmail)) errors.push("Format email invalide");

    const fullName = [row.prenom.trim(), row.nom.trim()].filter(Boolean).join(" ") || "Invité sans nom";
    return { ...row, fullName, telephone: normalizedTel, email: cleanEmail, isValid: errors.length === 0, errors };
  };

  const handleExcelFieldChange = (index: number, field: keyof ParsedGuestRow, value: any) => {
    setExcelRows((prev) => {
      const copy = [...prev];
      copy[index] = revalidateExcelRow({ ...copy[index], [field]: value });
      return copy;
    });
  };

  const handleExcelConfirm = async () => {
    if (validExcelRows.length === 0) {
      setError("Aucun invité valide à importer.");
      return;
    }
    setBusy(true);
    setError("");
    const res = await importGuestsAction(
      eventId,
      validExcelRows.map((g) => ({
        fullName: g.fullName,
        telephone: g.telephone || null,
        email: g.email || null,
        nombre_accompagnants: g.accompagnants,
        groupe: g.groupe || "Général",
      }))
    );
    setBusy(false);
    if (!res.success) {
      setError(res.error || "Erreur lors de l'import.");
      return;
    }
    onAdded();
    onClose();
  };

  const switchMode = (next: AddMode) => {
    setMode(next);
    setError("");
  };

  const wideModal = mode === "excel" && excelRows.length > 0;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className={`w-full ${wideModal ? "sm:max-w-4xl" : "sm:max-w-xl"} bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-gray-100 transition-all`}
      >
        {/* En-tête + 3 onglets clairs */}
        <div className="px-5 pt-5 pb-3 border-b border-gray-100 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl sm:text-2xl text-gray-900">Ajouter des invités</h2>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Fermer"
              className="w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 flex items-center justify-center cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-gray-100 text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchMode("manual")}
              className={`py-2 px-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "manual" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <UserPlus size={14} className={mode === "manual" ? "text-[#8f6f33]" : ""} />
              <span>Un invité</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode("contacts")}
              className={`py-2 px-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "contacts" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <BookUser size={14} className={mode === "contacts" ? "text-[#8f6f33]" : ""} />
              <span>Mes contacts</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode("excel")}
              className={`py-2 px-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "excel" ? "bg-white text-gray-900 shadow-xs" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <FileSpreadsheet size={14} className={mode === "excel" ? "text-[#8f6f33]" : ""} />
              <span>Fichier Excel</span>
            </button>
          </div>
        </div>

        {/* Erreur globale */}
        {error && (
          <div className="mx-5 mt-3 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <ShieldAlert size={15} className="shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* ==================== ONGLET 1 : UN INVITÉ ==================== */}
        {mode === "manual" && (
          <form onSubmit={handleManualSubmit} className="p-5 overflow-y-auto space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Nom &amp; Prénom *</label>
              <input
                type="text"
                required
                placeholder="Ex : Fatou Sow"
                value={manual.nom}
                onChange={(e) => setManual({ ...manual, nom: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Téléphone / WhatsApp</label>
                <input
                  type="text"
                  placeholder="Ex : +221 77 000 00 00"
                  value={manual.telephone}
                  onChange={(e) => setManual({ ...manual, telephone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Adresse email</label>
                <input
                  type="email"
                  placeholder="Ex : fatou@example.com"
                  value={manual.email}
                  onChange={(e) => setManual({ ...manual, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Groupe</label>
                <select
                  value={manual.groupe}
                  onChange={(e) => setManual({ ...manual, groupe: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30"
                >
                  {GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Statut</label>
                <select
                  value={manual.statut_rsvp}
                  onChange={(e) => setManual({ ...manual, statut_rsvp: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30"
                >
                  <option value="Non envoyé">⚪ À envoyer</option>
                  <option value="Envoyé">✉️ Envoyé</option>
                  <option value="Ouvert">👀 Ouvert</option>
                  <option value="Confirmé">✓ Présent</option>
                  <option value="Refusé">✕ Absent</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Accompagnants</label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  value={manual.nombre_accompagnants}
                  onChange={(e) => setManual({ ...manual, nombre_accompagnants: parseInt(e.target.value, 10) || 0 })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#b8924a]/30"
                />
              </div>
            </div>

            <div className="pt-3 flex gap-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busy || !manual.nom.trim()}
                className="flex-1 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-[#f0d999] font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy && <Loader2 size={14} className="animate-spin" />}
                <span>Enregistrer</span>
              </button>
            </div>
          </form>
        )}

        {/* ==================== ONGLET 2 : MES CONTACTS ==================== */}
        {mode === "contacts" && contactStep === "source" && (
          <div className="p-5 space-y-3 overflow-y-auto">
            {canPickPhoneBook && (
              <button
                type="button"
                onClick={handlePhoneBook}
                className="w-full flex items-center gap-3 p-4 rounded-2xl bg-black text-white text-left cursor-pointer hover:bg-neutral-900"
              >
                <BookUser size={22} className="text-[#f0d999] shrink-0" />
                <span>
                  <b className="block text-sm">Choisir dans mon répertoire</b>
                  <span className="text-xs text-white/70">Les contacts du téléphone s&apos;ouvrent : cochez, validez.</span>
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => contactFileRef.current?.click()}
              className="w-full flex items-center gap-3 p-4 rounded-2xl border border-gray-200 hover:border-[#b8924a]/60 text-left cursor-pointer transition-colors"
            >
              <FileUp size={22} className="text-[#b8924a] shrink-0" />
              <span>
                <b className="block text-sm text-gray-900">Importer un fichier de contacts</b>
                <span className="text-xs text-gray-500">Fichier .vcf (iPhone, iCloud, Android) ou .csv (Google Contacts, Outlook).</span>
              </span>
            </button>
            <input
              ref={contactFileRef}
              type="file"
              accept=".vcf,.csv,text/vcard,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleContactsFile(f);
                e.target.value = "";
              }}
            />

            {(isIos || !canPickPhoneBook) && (
              <details className="rounded-2xl bg-[#fbf7f0] border border-[#b8924a]/25 p-3 text-xs text-gray-700">
                <summary className="cursor-pointer font-semibold text-[#8f6f33] flex items-center gap-1.5">
                  <Smartphone size={14} /> Sur iPhone, comment obtenir le fichier ?
                </summary>
                <ol className="list-decimal pl-5 mt-2 space-y-1">
                  <li>
                    Ouvrez l&apos;app <b>Contacts</b>, touchez <b>Listes</b> en haut à gauche.
                  </li>
                  <li>
                    Gardez le doigt sur <b>Tous les contacts</b> (ou une liste), puis <b>Exporter</b>.
                  </li>
                  <li>
                    Enregistrez le fichier .vcf dans <b>Fichiers</b>, puis importez-le ici.
                  </li>
                </ol>
                <p className="mt-2 text-gray-500">Sur ordinateur : icloud.com/contacts ou contacts.google.com › Exporter.</p>
              </details>
            )}

            <div className="rounded-2xl border border-gray-200 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                <ClipboardPaste size={15} className="text-[#b8924a]" /> Ou collez une liste (un invité par ligne)
              </p>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={4}
                placeholder={"Awa Diop - 77 123 45 67\nMoussa Ndiaye, +33 6 12 34 56 78"}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs outline-none focus:ring-2 focus:ring-[#b8924a]/40"
              />
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={() => loadContacts(parsePaste(pasteText))}
                className="px-4 py-2 rounded-xl bg-black text-[#f0d999] text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                Continuer
              </button>
            </div>
          </div>
        )}

        {mode === "contacts" && contactStep === "pick" && (
          <>
            <div className="px-5 py-3 space-y-2.5 border-b border-gray-100">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-semibold text-gray-600">
                  Pays par défaut
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value as CountryCode)}
                    className="mt-1 w-full bg-gray-50 border border-gray-200 rounded-lg px-2 py-2 text-xs"
                  >
                    {countryOptions().map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} (+{c.dial})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-gray-600">
                  Groupe
                  <select
                    value={contactGroup}
                    onChange={(e) => setContactGroup(e.target.value)}
                    className="mt-1 w-full bg-gray-50 border border-gray-200 rounded-lg px-2 py-2 text-xs"
                  >
                    {GROUPS.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    value={contactQuery}
                    onChange={(e) => setContactQuery(e.target.value)}
                    placeholder="Rechercher un contact"
                    className="w-full pl-8 pr-3 py-2 rounded-lg bg-gray-50 border border-gray-200 text-xs outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setCheckedIds(new Set(shownContacts.filter(isContactSelectable).map((r) => r.id).concat([...checkedIds])))}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold cursor-pointer"
                >
                  Tout
                </button>
                <button
                  type="button"
                  onClick={() => setCheckedIds(new Set())}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold cursor-pointer"
                >
                  Aucun
                </button>
              </div>
            </div>

            <ul className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {shownContacts.map((r) => {
                const ok = isContactSelectable(r);
                return (
                  <li key={r.id}>
                    <label className={`flex items-center gap-3 px-5 py-3 ${ok ? "cursor-pointer hover:bg-gray-50" : "opacity-60"}`}>
                      <input
                        type="checkbox"
                        disabled={!ok}
                        checked={ok && checkedIds.has(r.id)}
                        onChange={() => toggleContact(r.id)}
                        className="w-4 h-4 accent-[#7d5f27] shrink-0"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-gray-900 truncate">{r.name || "Sans nom"}</span>
                        <span className={`block text-xs ${r.check.valid ? "text-gray-500" : "text-rose-600"}`}>
                          {r.check.valid ? r.check.pretty : `${r.phone || "Pas de numéro"} · numéro invalide`}
                        </span>
                      </span>
                      {r.already && (
                        <span className="text-[10px] font-bold uppercase text-[#8f6f33] bg-[#fbf7f0] px-2 py-1 rounded-full shrink-0">
                          Déjà invité
                        </span>
                      )}
                      {!r.already && r.dupList && (
                        <span className="text-[10px] font-bold uppercase text-amber-700 bg-amber-50 px-2 py-1 rounded-full shrink-0 flex items-center gap-1">
                          <AlertTriangle size={11} /> Doublon
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>

            <div className="px-5 py-3 border-t border-gray-100 flex gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setContactStep("source")}
                className="px-4 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold cursor-pointer"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={!selectedContacts.length || busy}
                onClick={handleImportContacts}
                className="flex-1 py-2.5 rounded-xl bg-black text-[#f0d999] text-xs font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy && <Loader2 size={14} className="animate-spin" />}
                Importer {selectedContacts.length} invité{selectedContacts.length > 1 ? "s" : ""}
              </button>
            </div>
          </>
        )}

        {/* ==================== ONGLET 3 : FICHIER EXCEL ==================== */}
        {mode === "excel" && excelRows.length === 0 && (
          <div className="p-5 space-y-4 overflow-y-auto">
            <input
              ref={excelFileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleExcelFileChange}
            />

            <button
              type="button"
              onClick={() => excelFileRef.current?.click()}
              className="w-full p-7 rounded-2xl border-2 border-dashed border-[#b8924a]/40 bg-[#fbf7f0]/60 hover:bg-[#fbf7f0] text-center space-y-2 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-white border border-[#b8924a]/25 text-[#8f6f33] flex items-center justify-center mx-auto shadow-2xs">
                <Upload size={22} />
              </div>
              <p className="text-sm font-bold text-gray-900">Choisir un fichier Excel ou CSV</p>
              <p className="text-xs text-gray-500">Colonnes attendues : Prénom, Nom, Téléphone, Email (.xlsx, .xls, .csv)</p>
            </button>

            <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80 text-xs">
              <span className="text-gray-600">Besoin d&apos;un fichier prêt à remplir ?</span>
              <button
                type="button"
                onClick={downloadGuestTemplateExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-gray-200 hover:border-[#b8924a]/50 text-gray-800 font-semibold shrink-0 cursor-pointer"
              >
                <Download size={13} className="text-[#8f6f33]" />
                <span>Modèle Excel</span>
              </button>
            </div>
          </div>
        )}

        {mode === "excel" && excelRows.length > 0 && (
          <>
            <div className="px-5 py-3 bg-gray-50/80 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-gray-700 font-semibold">{excelFileName}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 size={12} /> {validExcelRows.length} prêt{validExcelRows.length > 1 ? "s" : ""}
                </span>
                {errorExcelRows.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold inline-flex items-center gap-1">
                    <AlertCircle size={12} /> {errorExcelRows.length} à corriger
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setExcelRows([]);
                  setExcelFileName("");
                }}
                className="text-[#8f6f33] font-semibold hover:underline cursor-pointer"
              >
                Changer de fichier
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="border border-gray-200 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#fbf7f0] text-gray-700 uppercase text-[10px] tracking-wider border-b border-gray-200 font-bold">
                      <tr>
                        <th className="px-3 py-2.5">Prénom</th>
                        <th className="px-3 py-2.5">Nom</th>
                        <th className="px-3 py-2.5">Téléphone</th>
                        <th className="px-3 py-2.5">Email</th>
                        <th className="px-3 py-2.5 text-center">Places</th>
                        <th className="px-3 py-2.5">État</th>
                        <th className="px-3 py-2.5 text-center">Suppr.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {excelRows.map((g, idx) => (
                        <tr key={idx} className={g.isValid ? "hover:bg-gray-50/60" : "bg-rose-50/40"}>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={g.prenom}
                              onChange={(e) => handleExcelFieldChange(idx, "prenom", e.target.value)}
                              className="w-24 px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-[#b8924a]"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={g.nom}
                              onChange={(e) => handleExcelFieldChange(idx, "nom", e.target.value)}
                              className="w-24 px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-[#b8924a]"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={g.telephone}
                              onChange={(e) => handleExcelFieldChange(idx, "telephone", e.target.value)}
                              className="w-32 px-2 py-1 font-mono text-[11px] bg-white border border-gray-200 rounded-lg outline-none focus:ring-1 focus:ring-[#b8924a]"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="email"
                              value={g.email}
                              onChange={(e) => handleExcelFieldChange(idx, "email", e.target.value)}
                              className="w-36 px-2 py-1 text-[11px] bg-white border border-gray-200 rounded-lg outline-none focus:ring-1 focus:ring-[#b8924a]"
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="number"
                              min="1"
                              max="10"
                              value={g.places}
                              onChange={(e) => {
                                const p = Math.max(1, parseInt(e.target.value, 10) || 1);
                                handleExcelFieldChange(idx, "places", p);
                                handleExcelFieldChange(idx, "accompagnants", Math.max(0, p - 1));
                              }}
                              className="w-14 text-center px-1.5 py-1 bg-white border border-gray-200 rounded-lg text-xs font-semibold outline-none"
                            />
                          </td>
                          <td className="px-3 py-2">
                            {g.isValid ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                <CheckCircle2 size={11} /> Prêt
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full"
                                title={g.errors.join(", ")}
                              >
                                <AlertCircle size={11} /> {g.errors[0]}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => setExcelRows((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-gray-400 hover:text-rose-600 p-1 rounded-lg cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-3">
              <p className="text-xs text-gray-500">
                {validExcelRows.length} invité{validExcelRows.length > 1 ? "s" : ""} valide{validExcelRows.length > 1 ? "s" : ""} seront ajouté{validExcelRows.length > 1 ? "s" : ""}.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-700 text-xs font-semibold hover:bg-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={busy || validExcelRows.length === 0}
                  onClick={handleExcelConfirm}
                  className="px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-[#f0d999] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                  <span>Importer ({validExcelRows.length})</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
