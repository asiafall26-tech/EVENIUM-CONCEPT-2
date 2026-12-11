"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, MailCheck, RefreshCw, ShieldCheck, X } from "lucide-react";
import { createClient } from "@/utils/supabase/client";

interface EmailOtpModalProps {
  isOpen: boolean;
  email: string;
  onClose: () => void;
  onVerified: (user: any) => void;
}

/**
 * Modale de vérification d'adresse e-mail par code à 6 chiffres (OTP Supabase).
 * S'affiche automatiquement dès que « Confirm email » est activé dans Supabase Auth.
 */
export default function EmailOtpModal({ isOpen, email, onClose, onVerified }: EmailOtpModalProps) {
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCode("");
    setError(null);
    setInfo(null);
    setCooldown(45);
  }, [isOpen, email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (!isOpen) return null;

  const cleanEmail = email.trim().toLowerCase();

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = code.replace(/\s+/g, "").trim();
    if (token.length < 6) {
      setError("Veuillez saisir le code à 6 chiffres reçu par e-mail.");
      return;
    }

    setVerifying(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token,
        type: "signup",
      });

      if (verifyError || !data?.user) {
        // Fallback si le code correspond à un type "email"
        const retry = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token,
          type: "email",
        });
        if (retry.error || !retry.data?.user) {
          setError("Code invalide ou expiré. Vérifiez votre boîte mail (et vos spams) ou renvoyez un nouveau code.");
          setVerifying(false);
          return;
        }
        onVerified(retry.data.user);
        return;
      }

      onVerified(data.user);
    } catch {
      setError("Impossible de vérifier le code pour le moment. Réessayez.");
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    setInfo(null);
    try {
      const supabase = createClient();
      const { error: resendErr } = await supabase.auth.resend({
        type: "signup",
        email: cleanEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });
      if (resendErr) {
        setError(resendErr.message || "Impossible de renvoyer le code pour le moment.");
      } else {
        setInfo("Un nouveau code vient d'être envoyé à votre adresse e-mail.");
        setCooldown(45);
      }
    } catch {
      setError("Impossible de renvoyer le code.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !verifying) onClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#e4d8c4] overflow-hidden">
        <div className="px-6 pt-6 pb-4 border-b border-gray-100 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center shrink-0">
              <MailCheck size={22} />
            </div>
            <div>
              <h2 className="font-serif text-xl sm:text-2xl text-gray-900">Vérifiez votre e-mail</h2>
              <p className="text-xs text-gray-500 mt-0.5">Confirmation de votre vraie adresse</p>
            </div>
          </div>
          <button
            type="button"
            disabled={verifying}
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 flex items-center justify-center cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleVerify} className="p-6 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
            Nous avons envoyé un <strong>code de vérification à 6 chiffres</strong> à{" "}
            <strong className="text-gray-900 break-all">{cleanEmail}</strong>. Saisissez-le ci-dessous pour activer votre accès.
          </p>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-700 mb-1.5">
              Code reçu par e-mail
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              autoFocus
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
              className="w-full text-center tracking-[0.45em] font-mono text-2xl font-bold py-3.5 px-4 rounded-2xl bg-[#fbf9f5] border border-[#e4d8c4] text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#b8924a]/40"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {info && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 size={14} className="shrink-0" />
              <span>{info}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={verifying || code.length < 6}
            className="w-full py-3.5 px-5 rounded-full bg-black hover:bg-neutral-800 text-[#f0d999] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer transition-colors"
          >
            {verifying ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
            <span>{verifying ? "Vérification..." : "Confirmer mon e-mail"}</span>
          </button>

          <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2 text-xs text-gray-500">
            <span>Rien reçu ? Vérifiez vos spams.</span>
            <button
              type="button"
              disabled={cooldown > 0 || resending}
              onClick={handleResend}
              className="inline-flex items-center gap-1 font-semibold text-[#8f6f33] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer shrink-0"
            >
              <RefreshCw size={12} className={resending ? "animate-spin" : ""} />
              <span>{cooldown > 0 ? `Renvoyer (${cooldown}s)` : "Renvoyer le code"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
