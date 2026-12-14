"use client";

import { useState, useEffect, Suspense } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, Eye, EyeOff, CalendarHeart, MailCheck, KeyRound, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { Fleuron, LuxFrame } from "@/components/landing/LuxOrnaments";
import { login, requestPasswordResetAction } from "../auth-actions";
import { useRouter, useSearchParams } from "next/navigation";
import EmailOtpModal from "@/components/auth/EmailOtpModal";

const inputCls =
  "w-full bg-[#fffdf9] border border-[#e4d8c4] text-gray-900 rounded-xl px-4 py-3.5 focus:ring-2 focus:ring-[#b8924a]/25 focus:border-[#b8924a] outline-none transition-all placeholder:text-gray-400 text-sm";

function LoginSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn-lux w-full py-3.5 sm:py-4 text-xs sm:text-[13px] font-bold tracking-wide mt-2 disabled:opacity-60"
    >
      {pending ? (
        <div className="w-5 h-5 border-2 border-[#f5eee1] border-t-transparent rounded-full animate-spin" />
      ) : (
        <>
          <span>Se connecter</span>
          <ArrowRight size={16} strokeWidth={2} className="text-[#f0d999]" />
        </>
      )}
    </button>
  );
}

function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const searchParams = useSearchParams();
  const errorMsg = searchParams.get("error");
  const emailFromParams = searchParams.get("email") || "";
  const explicitRedirect = searchParams.get("redirectTo");
  const isUnconfirmed = errorMsg === "unconfirmed";

  // Modale code OTP (si e-mail non encore confirmé)
  const [otpOpen, setOtpOpen] = useState(false);

  // Mot de passe oublié
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState(emailFromParams);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (emailFromParams) setForgotEmail(emailFromParams);
  }, [emailFromParams]);

  // Espace prestataires en pause : connexion réservée aux organisateurs et à l'administrateur.
  // Sans redirection explicite, le serveur oriente selon le rôle (organisateur → /dashboard, admin → /admin).
  const effectiveRedirect = explicitRedirect || "/dashboard";

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setForgotBusy(true);
    setForgotFeedback(null);
    const res = await requestPasswordResetAction(forgotEmail);
    setForgotBusy(false);
    setForgotFeedback({
      ok: res.success,
      text: res.success ? res.message || "E-mail envoyé." : res.error || "Erreur lors de l'envoi.",
    });
  };

  return (
    <main
      className="theme-luxe bg-silk relative overflow-hidden min-h-dvh flex flex-col items-center justify-center px-4 font-sans text-gray-900"
      style={{
        paddingTop: "max(2rem, calc(env(safe-area-inset-top, 0px) + 1.5rem))",
        paddingBottom: "max(2rem, calc(env(safe-area-inset-bottom, 0px) + 1.5rem))",
      }}
    >
      <Image src="/hero/chandelier.png" alt="" aria-hidden width={268} height={124} className="absolute top-0 right-0 w-[55%] max-w-[420px] h-auto pointer-events-none" />
      <Image src="/hero/flowers.png" alt="" aria-hidden width={195} height={330} className="absolute bottom-0 right-0 w-[28%] max-w-[220px] h-auto pointer-events-none opacity-90" />

      <Link href="/" className="relative mb-6">
        <Image src="/logo-horizontal-dark.png" alt="Evenium" width={170} height={44} priority className="w-[150px] sm:w-[170px] h-auto object-contain" />
      </Link>

      <div className="card-lux relative w-full max-w-md p-6 sm:p-9 shadow-2xl">
        <LuxFrame className="inset-2.5" />
        <Fleuron className="mx-auto w-32 h-auto mb-2 opacity-90" />

        <div className="text-center relative z-10 mb-6">
          <h1 className="font-serif not-italic text-2xl sm:text-3xl text-[#1d120a] font-bold">
            Bienvenue sur Evenium
          </h1>
          <p className="text-[#5c4939] text-xs sm:text-sm mt-1.5 leading-relaxed">
            Connectez-vous pour suivre vos événements et vos invitations.
          </p>
        </div>

        {isUnconfirmed && (
          <div className="relative z-10 mb-5 p-4 bg-amber-50/90 border border-amber-200 text-amber-950 rounded-2xl text-xs space-y-2.5 text-center">
            <p className="font-semibold flex items-center justify-center gap-1.5">
              <MailCheck size={15} className="text-[#8f6f33]" />
              <span>Confirmez votre adresse e-mail</span>
            </p>
            <p className="text-amber-900/90 leading-relaxed">
              Un code de confirmation a été envoyé à <strong>{emailFromParams || "votre boîte mail"}</strong>.
            </p>
            {emailFromParams && (
              <button
                type="button"
                onClick={() => setOtpOpen(true)}
                className="px-4 py-2 rounded-full bg-black text-[#f0d999] text-xs font-bold cursor-pointer"
              >
                Saisir mon code à 6 chiffres
              </button>
            )}
          </div>
        )}

        {errorMsg && !isUnconfirmed && (
          <div className="relative z-10 mb-5 p-3.5 bg-red-50/90 border border-red-200 text-red-700 rounded-xl text-xs sm:text-sm font-medium text-center">
            {errorMsg}
          </div>
        )}

        {forgotOpen ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4 relative z-10">
            <div className="p-3.5 rounded-2xl bg-[#fbf7f0] border border-[#e4d8c4] text-xs text-[#5c4939] flex items-start gap-2.5">
              <KeyRound size={16} className="text-[#8f6f33] shrink-0 mt-0.5" />
              <span>Saisissez votre adresse e-mail pour recevoir un lien de réinitialisation de mot de passe.</span>
            </div>

            <label className="block">
              <span className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                Votre adresse e-mail
              </span>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="vous@exemple.com"
                className={inputCls}
              />
            </label>

            {forgotFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-medium flex items-start gap-2 ${
                  forgotFeedback.ok
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                    : "bg-red-50 border border-red-200 text-red-700"
                }`}
              >
                {forgotFeedback.ok && <CheckCircle2 size={14} className="shrink-0 mt-0.5" />}
                <span>{forgotFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={forgotBusy}
              className="btn-lux w-full py-3.5 text-xs font-bold tracking-wide"
            >
              {forgotBusy ? "Envoi en cours..." : "Recevoir le lien de réinitialisation"}
            </button>

            <button
              type="button"
              onClick={() => {
                setForgotOpen(false);
                setForgotFeedback(null);
              }}
              className="w-full text-center text-xs font-semibold text-[#8f6f33] hover:underline cursor-pointer"
            >
              ← Retour à la connexion
            </button>
          </form>
        ) : (
        <form action={login} className="space-y-4 relative z-10">
          {explicitRedirect && <input type="hidden" name="redirectTo" value={explicitRedirect} />}

          <label className="block">
            <span className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
              Adresse e-mail
            </span>
            <input
              name="email"
              type="email"
              required
              defaultValue={emailFromParams}
              autoComplete="email"
              placeholder="vous@exemple.com"
              className={inputCls}
            />
          </label>

          <label className="block">
            <div className="flex items-center justify-between mb-1.5">
              <span className="block text-xs font-bold uppercase tracking-wider text-gray-700">Mot de passe</span>
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-[11px] font-semibold text-[#8f6f33] hover:underline cursor-pointer"
              >
                Mot de passe oublié ?
              </button>
            </div>
            <span className="relative block">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                className={`${inputCls} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </span>
          </label>

          <LoginSubmitButton />
        </form>
        )}

        <div className="relative z-10 mt-6 pt-5 border-t border-[#d9c08c]/30 text-center">
          <p className="text-xs text-gray-600 mb-2">Pas encore de compte organisateur ?</p>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8f6f33] hover:text-[#5c4939] underline underline-offset-4"
          >
            <CalendarHeart size={13} /> Créer mon compte gratuit
          </Link>
        </div>
      </div>

      <EmailOtpModal
        isOpen={otpOpen}
        email={emailFromParams}
        onClose={() => setOtpOpen(false)}
        onVerified={() => {
          setOtpOpen(false);
          router.push(effectiveRedirect);
          router.refresh();
        }}
      />
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh flex items-center justify-center bg-[#faf8f4] text-stone-500 text-sm">Chargement...</div>}>
      <LoginForm />
    </Suspense>
  );
}
