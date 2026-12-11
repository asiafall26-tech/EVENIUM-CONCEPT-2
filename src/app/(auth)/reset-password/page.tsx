"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { Fleuron, LuxFrame } from "@/components/landing/LuxOrnaments";

const inputCls =
  "w-full bg-[#fffdf9] border border-[#e4d8c4] text-gray-900 rounded-xl px-4 py-3.5 focus:ring-2 focus:ring-[#b8924a]/25 focus:border-[#b8924a] outline-none transition-all placeholder:text-gray-400 text-sm";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError("Le mot de passe doit contenir au moins 6 caractères.");
      return;
    }
    if (password !== confirm) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message || "Lien expiré ou session invalide. Demandez un nouveau lien.");
        setSaving(false);
        return;
      }
      setDone(true);
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 1500);
    } catch {
      setError("Impossible de modifier le mot de passe pour le moment.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="theme-luxe bg-silk min-h-dvh flex flex-col items-center justify-center px-4 py-12 font-sans text-gray-900">
      <Link href="/" className="mb-6">
        <Image src="/logo-horizontal-dark.png" alt="Evenium" width={160} height={42} priority className="h-auto object-contain" />
      </Link>

      <div className="card-lux relative w-full max-w-md p-6 sm:p-9 shadow-2xl">
        <LuxFrame className="inset-2.5" />
        <Fleuron className="mx-auto w-28 h-auto mb-3 opacity-90" />

        <div className="text-center relative z-10 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-[#f5eee1] text-[#8f6f33] flex items-center justify-center mx-auto mb-3">
            <KeyRound size={20} />
          </div>
          <h1 className="font-serif not-italic text-2xl sm:text-3xl text-[#1d120a] font-bold">
            Nouveau mot de passe
          </h1>
          <p className="text-xs sm:text-sm text-[#5c4939] mt-1">
            Choisissez votre nouveau mot de passe Evenium.
          </p>
        </div>

        {done ? (
          <div className="relative z-10 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-center space-y-2">
            <CheckCircle2 size={28} className="mx-auto text-emerald-600" />
            <p className="font-semibold text-sm">Mot de passe mis à jour !</p>
            <p className="text-xs text-emerald-800">Redirection vers votre espace en cours...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 relative z-10">
            <label className="block">
              <span className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                Nouveau mot de passe
              </span>
              <span className="relative block">
                <input
                  type={showPwd ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 caractères"
                  className={`${inputCls} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            <label className="block">
              <span className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                Confirmer le mot de passe
              </span>
              <input
                type={showPwd ? "text" : "password"}
                required
                minLength={6}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Retapez le mot de passe"
                className={inputCls}
              />
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="btn-lux w-full py-3.5 text-xs font-bold tracking-wide inline-flex items-center justify-center gap-2"
            >
              {saving && <Loader2 size={15} className="animate-spin" />}
              <span>{saving ? "Enregistrement..." : "Mettre à jour le mot de passe"}</span>
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
