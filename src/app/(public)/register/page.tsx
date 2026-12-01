"use client";

import Link from "next/link";
import { ArrowRight, CalendarHeart } from "lucide-react";
import { useSearchParams } from "next/navigation";

export default function RegisterPage() {
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirectTo");

  return (
    <main className="bg-[#fbf8f3] flex-1 px-4 py-16 sm:py-24">
      <div className="max-w-lg mx-auto">
        <div className="text-center mb-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8f6f33] mb-3">
            Bienvenue sur Evenium
          </p>
          <h1 className="font-serif not-italic text-4xl sm:text-5xl text-[#1f160f]">
            Créer un compte
          </h1>
          <p className="text-sm sm:text-base text-[#5c4f42] mt-3 leading-relaxed">
            Choisissez votre invitation et personnalisez-la. Votre espace organisateur est créé automatiquement au moment de valider votre événement.
          </p>
        </div>

        <section className="rounded-3xl bg-white p-8 shadow-[0_14px_40px_-16px_rgba(31,22,15,0.1)] flex flex-col items-center text-center">
          <span className="w-12 h-12 rounded-2xl bg-[#f7efe2] text-[#8f6f33] flex items-center justify-center">
            <CalendarHeart size={22} />
          </span>
          <h2 className="font-serif not-italic text-2xl text-[#1f160f] mt-4">
            Espace Organisateur
          </h2>
          <p className="text-sm text-[#5c4f42] mt-2 leading-relaxed">
            Créez votre invitation interactive, partagez votre lien officiel et suivez les confirmations (RSVP) de vos invités en temps réel.
          </p>
          <Link
            href="/create"
            className="mt-7 w-full py-3.5 px-6 rounded-full bg-[#1f160f] hover:bg-[#312217] text-[#f7e7c2] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all"
          >
            <span>Créer mon invitation</span>
            <ArrowRight size={16} strokeWidth={1.75} className="text-[#e7c97f]" />
          </Link>
        </section>

        <p className="text-center text-sm text-[#5c4f42] mt-8">
          Déjà inscrit ?{" "}
          <Link
            href={redirectTo ? `/login?redirectTo=${encodeURIComponent(redirectTo)}` : "/login"}
            className="font-semibold text-[#8f6f33] hover:underline ml-1"
          >
            Se connecter
          </Link>
        </p>
      </div>
    </main>
  );
}
