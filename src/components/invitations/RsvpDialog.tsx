"use client";

import { useEffect, useState } from "react";
import { Check, Heart, Loader2, X } from "lucide-react";
import { checkPhone, countryOptions, DEFAULT_COUNTRY } from "@/lib/phone";
import type { CountryCode } from "libphonenumber-js";

/** Messages de remerciement par défaut (modifiables par l'organisateur dans son tableau de bord) */
export const DEFAULT_THANKS = {
  yes: "Merci pour votre réponse {prénom} ! Nous avons hâte de vous retrouver.",
  no: "Merci pour votre retour {prénom}. Vous allez nous manquer.",
};

export interface RsvpRequest {
  attending: boolean;
  name: string;
  /** Numéro déjà connu (lien personnel) ou saisi dans le modèle */
  knownPhone?: string | null;
  thanks?: { yes?: string; no?: string } | null;
  eventName?: string;
  /** Enregistre la réponse avec le numéro au format international */
  submit: (phoneE164: string) => Promise<void>;
}

type Pending = RsvpRequest & { resolve: () => void; reject: (e: Error) => void };
let open: ((p: Pending) => void) | null = null;

/**
 * Réponse d'un invité : numéro avec indicatif obligatoire, enregistrement, puis message de remerciement de l'hôte.
 * Renvoie une promesse résolue une fois la réponse enregistrée.
 */
export function askRsvp(req: RsvpRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!open) { reject(new Error("RsvpDialogHost absent")); return; }
    open({ ...req, resolve, reject });
  });
}

/** {prénom} → prénom de l'invité, {événement} → nom de l'événement */
const fill = (tpl: string, name: string, eventName?: string) => {
  const first = name.trim().split(/\s+/)[0] || "";
  return tpl
    .replace(/\{pr[ée]nom\}/gi, first)
    .replace(/\{[ée]v[ée]nement\}/gi, eventName || "")
    .replace(/ +([.,])/g, "$1")
    .replace(/ {2,}/g, " ")
    .trim();
};

/** À monter une fois (gabarit de la page invitée) */
export function RsvpDialogHost() {
  const [req, setReq] = useState<Pending | null>(null);
  const [step, setStep] = useState<"phone" | "saving" | "thanks">("phone");
  const [country, setCountry] = useState<CountryCode>(DEFAULT_COUNTRY);
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    open = (p) => {
      setError("");
      setReq(p);
      const known = checkPhone(p.knownPhone, DEFAULT_COUNTRY);
      if (known.valid) {
        setStep("saving");
        save(p, known.e164);
      } else {
        setStep("phone");
        setNumber("");
      }
    };
    return () => { open = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (p: Pending, e164: string) => {
    setStep("saving");
    try {
      await p.submit(e164);
      setStep("thanks");
      p.resolve();
    } catch {
      setError("La réponse n'a pas pu être enregistrée. Vérifiez votre connexion et réessayez.");
      setStep("phone");
    }
  };

  const confirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!req) return;
    const c = checkPhone(number, country);
    if (!c.valid) {
      setError("Numéro invalide pour ce pays. Vérifiez l'indicatif et le numéro.");
      return;
    }
    setError("");
    save(req, c.e164);
  };

  const close = () => {
    if (req && step === "phone") req.reject(new Error("Réponse annulée"));
    setReq(null);
  };

  if (!req) return null;
  const msg = fill((req.attending ? req.thanks?.yes : req.thanks?.no) || (req.attending ? DEFAULT_THANKS.yes : DEFAULT_THANKS.no), req.name, req.eventName);
  const dial = countryOptions().find((c) => c.code === country)?.dial;

  return (
    <div className="fixed inset-0 z-[2147483000] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200" role="dialog" aria-modal="true">
      <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] relative animate-in slide-in-from-bottom-4 duration-300">
        {step !== "saving" && (
          <button type="button" onClick={close} aria-label="Fermer" className="absolute top-3 right-3 w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 flex items-center justify-center">
            <X size={18} />
          </button>
        )}

        {step === "phone" && (
          <form onSubmit={confirm} className="space-y-4">
            <div>
              <h2 className="font-serif text-2xl text-gray-900">Votre numéro</h2>
              <p className="text-sm text-gray-500 mt-1">Pour confirmer votre réponse, indiquez votre numéro avec l&apos;indicatif du pays.</p>
            </div>
            <div className="flex gap-2">
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value as CountryCode)}
                aria-label="Pays"
                className="w-[44%] min-w-0 bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-3 text-sm focus:ring-2 focus:ring-[#b8924a] outline-none"
              >
                {countryOptions().map((c) => (
                  <option key={c.code} value={c.code}>{c.name} (+{c.dial})</option>
                ))}
              </select>
              <div className="flex-1 min-w-0 flex items-center bg-gray-50 border border-gray-200 rounded-xl focus-within:ring-2 focus-within:ring-[#b8924a]">
                <span className="pl-3 text-sm text-gray-500 shrink-0">+{dial}</span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  autoFocus
                  required
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  placeholder="77 123 45 67"
                  className="w-full min-w-0 bg-transparent px-2 py-3 text-base outline-none"
                />
              </div>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button type="submit" className="w-full py-3.5 rounded-2xl bg-black text-[#f0d999] font-bold text-sm">
              Valider ma réponse
            </button>
          </form>
        )}

        {step === "saving" && (
          <div className="py-10 flex flex-col items-center gap-3 text-gray-500">
            <Loader2 className="animate-spin text-[#b8924a]" size={30} />
            <p className="text-sm">Enregistrement de votre réponse…</p>
          </div>
        )}

        {step === "thanks" && (
          <div className="text-center py-2">
            <div className="w-16 h-16 rounded-full bg-[#fbf7f0] border border-[#b8924a]/40 mx-auto flex items-center justify-center">
              {req.attending ? <Heart size={28} className="text-[#b8924a] fill-[#b8924a]/20" /> : <Check size={28} className="text-[#b8924a]" />}
            </div>
            <p className="font-serif text-xl sm:text-2xl text-gray-900 mt-4 leading-snug whitespace-pre-line">{msg}</p>
            {req.eventName && <p className="text-xs uppercase tracking-[0.2em] text-[#8f6f33] mt-3">{req.eventName}</p>}
            <button type="button" onClick={() => setReq(null)} className="mt-6 w-full py-3.5 rounded-2xl bg-black text-[#f0d999] font-bold text-sm">
              Fermer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
