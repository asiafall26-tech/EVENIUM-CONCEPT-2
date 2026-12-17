"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { User } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { isSuperAdminEmail } from "@/lib/adminAuth";

export function PublicFooter() {
  const pathname = usePathname();
  const [user, setUser] = useState<{ id: string; role?: string } | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const checkUser = async () => {
      const { data } = await supabase.auth.getUser();
      if (!data?.user?.id) {
        setUser(null);
        return;
      }
      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, role")
          .eq("id", data.user.id)
          .maybeSingle();

        const role = profile?.role || data.user.user_metadata?.role || (isSuperAdminEmail(data.user.email) ? "admin" : "client");
        setUser({ id: data.user.id, role });
      } catch {
        const role = data.user.user_metadata?.role || "client";
        setUser({ id: data.user.id, role });
      }
    };

    checkUser();

    const { data: authSub } = supabase.auth.onAuthStateChange(() => {
      checkUser();
    });

    return () => {
      authSub.subscription?.unsubscribe();
    };
  }, []);

  // Hide the marketing footer during the creation funnel, private cards, and payment pages
  if (pathname.startsWith('/create') || pathname.startsWith('/carte/') || pathname.startsWith('/paiement')) {
    return null;
  }

  const dashboardHref =
    user?.role === "prestataire"
      ? "/prestataire"
      : user?.role === "admin"
        ? "/admin"
        : "/dashboard";

  return (
    <footer
      className="bg-velvet-dark relative text-[#e9dcc6] pt-14 pb-10 mt-auto border-t border-[#c9a45e]/25"
      style={{
        backgroundColor: "#150d07",
        backgroundImage: "linear-gradient(180deg, #1d120a 0%, #110b06 100%)",
        paddingBottom: "max(2.5rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))",
        paddingLeft: "env(safe-area-inset-left, 0px)",
        paddingRight: "env(safe-area-inset-right, 0px)",
      }}
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col items-center text-center gap-6">
        <Image src="/logo-horizontal-light.png" alt="Evenium" width={150} height={38} className="w-[128px] h-auto object-contain" />
        <p className="font-serif italic text-base text-[#e7c97f]">L&apos;élite de l&apos;événementiel</p>
        <nav
          className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3.5 text-[11px] uppercase tracking-[0.2em] text-[#f3e8d6]"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "center",
            columnGap: "1.75rem",
            rowGap: "0.9rem",
            color: "#f3e8d6",
          }}
        >
          {user ? (
            <Link href={dashboardHref} className="hover:text-[#f0d999] transition-colors flex items-center gap-2">
              <User size={14} className="text-[#c9a45e]" />
              Tableau de bord
            </Link>
          ) : (
            <Link href="/login" className="hover:text-[#f0d999] transition-colors flex items-center gap-2">
              <User size={14} className="text-[#c9a45e]" />
              Se connecter
            </Link>
          )}
          <Link href="/invitations?cat=invitations&format=anim%C3%A9e" className="hover:text-[#f0d999] transition-colors">
            Invitations animées
          </Link>
          <Link href="/invitations?cat=invitations&format=statique" className="hover:text-[#f0d999] transition-colors">
            Cartes statiques
          </Link>
          <Link href="/invitations?cat=voeux" className="hover:text-[#f0d999] transition-colors">
            Vœux
          </Link>
          <Link href="/invitations?cat=mots_doux" className="hover:text-[#f0d999] transition-colors">
            Mots doux
          </Link>
          <Link href="/invitations?cat=couple" className="hover:text-[#f0d999] transition-colors">
            Couple
          </Link>
        </nav>
        <p className="text-xs text-[#e9dcc6]/60">© 2026 Evenium. Tous droits réservés.</p>
      </div>
    </footer>
  );
}
