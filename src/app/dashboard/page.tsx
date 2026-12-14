"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { Plus, ChevronRight, Calendar } from "lucide-react";
import { useEvents } from "@/store/EventsContext";
import { createClient } from "@/utils/supabase/client";
import { ContactSupportButton } from "@/components/ContactSupportButton";

const parseDate = (d?: string) => {
  if (!d || d === "À définir") return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00` : d);
  return Number.isNaN(date.getTime()) ? null : date;
};
const daysUntil = (d: Date) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const t = new Date(d);
  t.setHours(0, 0, 0, 0);
  return Math.round((t.getTime() - today.getTime()) / 86_400_000);
};

/** Accueil du client : ses événements, rien d'autre. */
export default function DashboardPage() {
  const { events, isLoaded } = useEvents();
  const [firstName, setFirstName] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data?.user) return;
      const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", data.user.id).maybeSingle();
      const full = profile?.full_name?.trim() || data.user.user_metadata?.full_name?.trim() || "";
      setFirstName(full.split(" ")[0] || "");
    });
  }, []);

  const sorted = useMemo(
    () => [...events].sort((a, b) => (parseDate(a.date)?.getTime() ?? Infinity) - (parseDate(b.date)?.getTime() ?? Infinity)),
    [events]
  );

  return (
    <div className="max-w-3xl mx-auto w-full space-y-6 animate-in fade-in duration-300">
      <div className="flex items-end justify-between gap-3 pt-1">
        <h1 className="font-serif text-3xl sm:text-4xl text-gray-900">
          Bonjour{firstName && <span className="text-[#8f6f33]">, {firstName}</span>}
        </h1>
        <Link
          href="/dashboard/new"
          className="inline-flex items-center gap-1.5 rounded-full bg-black px-4 py-2.5 text-xs font-bold text-[#f0d999] hover:bg-neutral-800 shrink-0"
        >
          <Plus size={15} /> <span className="hidden sm:inline">Nouvelle invitation</span><span className="sm:hidden">Créer</span>
        </Link>
      </div>

      {!isLoaded ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="bg-white rounded-3xl border border-gray-200/80 p-5 flex items-center gap-4 animate-pulse">
              <div className="w-16 h-16 rounded-2xl bg-gray-100 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-5 w-48 bg-gray-100 rounded-lg" />
                <div className="h-3.5 w-32 bg-gray-100 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#b8924a]/40 bg-white/70 p-10 text-center">
          <p className="text-gray-600">Aucune invitation pour le moment.</p>
          <Link href="/dashboard/new" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#8f6f33]">
            <Plus size={16} /> Créer mon invitation
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((event) => {
            const d = parseDate(event.date);
            const inDays = d ? daysUntil(d) : null;
            const isPendingPayment = String(event.status) === "pending_payment";
            return (
              <Link key={event.id} href={`/dashboard/events/${event.id}`} className="group block">
                <article className={`bg-white rounded-3xl border shadow-sm p-4 sm:p-5 flex items-center gap-4 hover:border-[#b8924a]/50 transition-colors ${isPendingPayment ? "border-amber-300/90" : "border-gray-200/80"}`}>
                  <div className="shrink-0 w-16 h-16 rounded-2xl bg-[#f5eee1] border border-[#e4d8c4] flex flex-col items-center justify-center text-[#7a5e2b]">
                    {d ? (
                      <>
                        <span className="font-serif text-2xl leading-none">{d.getDate()}</span>
                        <span className="text-[10px] uppercase tracking-wider mt-1">{d.toLocaleDateString("fr-FR", { month: "short" })}</span>
                      </>
                    ) : (
                      <Calendar size={20} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-serif text-lg sm:text-xl text-gray-900 leading-snug truncate group-hover:text-[#8f6f33]">{event.name}</h2>
                      {isPendingPayment && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800 shrink-0">
                          Paiement en attente
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      <strong className="text-gray-800">{event.guests?.confirmed || 0}</strong> présent{(event.guests?.confirmed || 0) > 1 ? "s" : ""}
                      {inDays !== null && inDays >= 0 && <span> · {inDays === 0 ? "Aujourd'hui" : `J-${inDays}`}</span>}
                      {inDays !== null && inDays < 0 && <span> · Terminé</span>}
                    </p>
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-gray-300 group-hover:text-[#b8924a]" />
                </article>
              </Link>
            );
          })}
        </div>
      )}

      <div className="flex justify-center pt-2 pb-4">
        <ContactSupportButton audience="client" label="Contacter le support" fullWidth={false} className="!gap-2 px-5 py-2.5 rounded-full border border-gray-200 bg-white hover:!bg-white hover:!text-black hover:border-[#b8924a]/50" />
      </div>
    </div>
  );
}
