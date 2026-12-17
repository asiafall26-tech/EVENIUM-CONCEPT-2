"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect, Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { X, ArrowRight, Menu, ChevronRight, LayoutDashboard, User } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { isSuperAdminEmail } from "@/lib/adminAuth";

const MENU_LINKS = [
  {
    href: "/invitations?cat=invitations&format=anim%C3%A9e",
    label: "Invitations animées",
    sub: "Vidéo d'ouverture, musique & suivi RSVP",
  },
  {
    href: "/invitations?cat=invitations&format=statique",
    label: "Cartes statiques",
    sub: "Cartes HD prêtes à partager sur WhatsApp",
  },
  {
    href: "/invitations?cat=voeux",
    label: "Vœux & Célébrations",
    sub: "Cartes animées et félicitations",
  },
  {
    href: "/invitations?cat=mots_doux",
    label: "Mots doux",
    sub: "Lettres scellées & attentions romantiques",
  },
  {
    href: "/invitations?cat=couple",
    label: "Espace Couple",
    sub: "Invitations secrètes à deux",
  },
];

function DesktopNavLinks({ pathname }: { pathname: string }) {
  const searchParams = useSearchParams();
  const cat = (searchParams.get("cat") || searchParams.get("category") || "").toLowerCase();
  const fmt = (searchParams.get("format") || searchParams.get("type") || "").toLowerCase();

  const isCollection = pathname === "/invitations" && !cat && !fmt;
  const isVoeux = pathname.startsWith("/voeux") || (pathname === "/invitations" && (cat === "voeux" || cat === "vœux" || cat === "voeu"));
  const isMotsDoux = pathname.startsWith("/mots-doux") || (pathname === "/invitations" && (cat === "mots_doux" || cat === "mots-doux" || cat === "mot_doux"));
  const isCouple = pathname.startsWith("/couple") || (pathname === "/invitations" && cat === "couple");

  return (
    <nav className="hidden md:flex items-center" style={{ gap: "1.4rem" }}>
      <Link
        href="/invitations"
        className="text-xs font-semibold uppercase tracking-[0.14em] transition-colors whitespace-nowrap"
        style={{ color: isCollection ? "#8f6f33" : "#2b1d12" }}
      >
        Collection
      </Link>
      <Link
        href="/invitations?cat=voeux"
        className="text-xs font-semibold uppercase tracking-[0.14em] transition-colors whitespace-nowrap"
        style={{ color: isVoeux ? "#8f6f33" : "#2b1d12" }}
      >
        Vœux
      </Link>
      <Link
        href="/invitations?cat=mots_doux"
        className="text-xs font-semibold uppercase tracking-[0.14em] transition-colors whitespace-nowrap"
        style={{ color: isMotsDoux ? "#8f6f33" : "#2b1d12" }}
      >
        Mots doux
      </Link>
      <Link
        href="/invitations?cat=couple"
        className="text-xs font-semibold uppercase tracking-[0.14em] transition-colors whitespace-nowrap"
        style={{ color: isCouple ? "#8f6f33" : "#2b1d12" }}
      >
        Couple
      </Link>
    </nav>
  );
}

export function PublicHeader() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<{ id: string; role?: string; name?: string } | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const loadUser = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser) {
        setUser(null);
        return;
      }
      const role = isSuperAdminEmail(authUser.email)
        ? "admin"
        : authUser.user_metadata?.role === "prestataire"
          ? "prestataire"
          : "client";
      const name = authUser.user_metadata?.full_name || authUser.email?.split("@")[0] || "";
      setUser({ id: authUser.id, role, name });
    };

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadUser();
      } else {
        setUser(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  if (pathname.startsWith("/create") || pathname.startsWith("/carte/") || pathname.startsWith("/paiement")) {
    return null;
  }

  const dashboardHref =
    user?.role === "prestataire"
      ? "/prestataire"
      : user?.role === "admin"
        ? "/admin"
        : "/dashboard";

  const dashboardLabel =
    user?.role === "prestataire"
      ? "Espace Prestataire"
      : "Mon Espace";

  return (
    <header
      className="sticky top-0 z-50 backdrop-blur-xl transition-all"
      style={{
        backgroundColor: "rgba(250, 243, 232, 0.96)",
        borderBottom: "1px solid rgba(217, 192, 140, 0.45)",
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingLeft: "env(safe-area-inset-left, 0px)",
        paddingRight: "env(safe-area-inset-right, 0px)",
      }}
    >
      <div
        className="max-w-7xl mx-auto h-16 sm:h-20 grid grid-cols-3 md:flex items-center justify-between"
        style={{
          paddingLeft: "clamp(0.85rem, 3vw, 2rem)",
          paddingRight: "clamp(0.85rem, 3vw, 2rem)",
          gap: "0.5rem",
        }}
      >
        {/* GAUCHE : Menu hamburger élégant (mobile) / Logo + nav (desktop) */}
        <div className="flex items-center justify-start" style={{ gap: "1.75rem" }}>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? "Fermer le menu" : "Ouvrir le menu"}
            className="md:hidden inline-flex items-center justify-center rounded-full transition-colors cursor-pointer"
            style={{
              width: "2.35rem",
              height: "2.35rem",
              border: "1px solid rgba(201, 164, 94, 0.45)",
              backgroundColor: "#fffdf9",
              color: "#22160d",
            }}
          >
            {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>

          {/* Logo desktop */}
          <Link href="/" className="hidden md:flex items-center shrink-0 group">
            <Image
              src="/logo-horizontal-dark.png"
              alt="Evenium"
              width={140}
              height={36}
              className="object-contain w-[118px] lg:w-[132px] h-auto transition-transform group-hover:scale-105"
              priority
            />
          </Link>

          {/* Navigation desktop sobre (sans emojis) */}
          <Suspense fallback={null}>
            <DesktopNavLinks pathname={pathname} />
          </Suspense>
        </div>

        {/* CENTRE (mobile uniquement) : Logo Evenium centré */}
        <div className="flex md:hidden items-center justify-center">
          <Link href="/" onClick={() => setMobileMenuOpen(false)} className="inline-flex items-center">
            <Image
              src="/logo-horizontal-dark.png"
              alt="Evenium"
              width={120}
              height={32}
              className="object-contain w-[94px] h-auto"
              priority
            />
          </Link>
        </div>

        {/* DROITE : Action principale sobre & équilibrée */}
        <div className="flex items-center justify-end" style={{ gap: "0.75rem" }}>
          {user ? (
            <Link
              href={dashboardHref}
              className="hidden md:inline-flex items-center rounded-full font-semibold transition-all"
              style={{
                gap: "0.45rem",
                padding: "0.55rem 1rem",
                fontSize: "0.75rem",
                backgroundColor: "#281a10",
                color: "#f7e7b4",
                border: "1px solid rgba(184, 146, 74, 0.4)",
              }}
            >
              <LayoutDashboard size={14} style={{ color: "#c9a45e" }} />
              <span>{dashboardLabel}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="hidden md:inline-flex items-center font-semibold transition-colors"
              style={{
                gap: "0.35rem",
                padding: "0.5rem 0.75rem",
                fontSize: "0.78rem",
                color: "#2b1d12",
              }}
            >
              <User size={14} />
              <span>Se connecter</span>
            </Link>
          )}

          <Link
            href="/create"
            className="btn-lux shrink-0 whitespace-nowrap shadow-md"
            style={{
              padding: "0.58rem 1rem",
              fontSize: "0.68rem",
              letterSpacing: "0.1em",
            }}
          >
            <span className="md:hidden">Créer</span>
            <span className="hidden md:inline">Créer mon invitation</span>
            <ArrowRight size={13} style={{ color: "#f0d999" }} className="hidden sm:inline-block" />
          </Link>
        </div>
      </div>

      {/* Menu déroulant mobile épuré Haute Couture */}
      {mobileMenuOpen && (
        <div
          className="md:hidden shadow-2xl animate-in slide-in-from-top-2 duration-200"
          style={{
            backgroundColor: "#faf4ea",
            borderTop: "1px solid rgba(217, 192, 140, 0.4)",
            borderBottom: "1px solid rgba(201, 164, 94, 0.45)",
            padding: "1.25rem 1.15rem 1.5rem",
          }}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "1.25rem",
              border: "1px solid #e8dcc7",
              overflow: "hidden",
              marginBottom: "1rem",
            }}
          >
            {MENU_LINKS.map((item, idx) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between transition-colors"
                style={{
                  padding: "1rem 1.15rem",
                  borderBottom: idx < MENU_LINKS.length - 1 ? "1px solid #f1e7d7" : "none",
                }}
              >
                <div>
                  <p
                    className="font-serif font-semibold"
                    style={{ fontSize: "1.02rem", color: "#1d120a", lineHeight: 1.25 }}
                  >
                    {item.label}
                  </p>
                  <p style={{ fontSize: "0.76rem", color: "#7c6f60", marginTop: "0.18rem" }}>
                    {item.sub}
                  </p>
                </div>
                <ChevronRight size={16} style={{ color: "#b8924a" }} className="shrink-0" />
              </Link>
            ))}
          </div>

          {/* Compte & action bas de menu */}
          {user ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div
                className="flex items-center justify-between"
                style={{
                  backgroundColor: "#ffffff",
                  borderRadius: "1.1rem",
                  border: "1px solid #e8dcc7",
                  padding: "0.85rem 1rem",
                }}
              >
                <div className="flex items-center" style={{ gap: "0.75rem" }}>
                  <div
                    className="rounded-full flex items-center justify-center font-bold"
                    style={{
                      width: "2.15rem",
                      height: "2.15rem",
                      backgroundColor: "#281a10",
                      color: "#f7e7b4",
                      fontSize: "0.8rem",
                    }}
                  >
                    {user.name ? user.name.charAt(0).toUpperCase() : "U"}
                  </div>
                  <div>
                    <p style={{ fontSize: "0.85rem", fontWeight: 700, color: "#1d120a", lineHeight: 1.2 }}>
                      {user.name || "Compte connecté"}
                    </p>
                    <p style={{ fontSize: "0.72rem", color: "#7c6f60" }}>
                      Compte connecté
                    </p>
                  </div>
                </div>
                <Link
                  href={dashboardHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-full font-semibold inline-flex items-center"
                  style={{
                    gap: "0.35rem",
                    padding: "0.5rem 0.95rem",
                    fontSize: "0.75rem",
                    backgroundColor: "#281a10",
                    color: "#f7e7b4",
                  }}
                >
                  <LayoutDashboard size={13} style={{ color: "#c9a45e" }} />
                  <span>{dashboardLabel}</span>
                </Link>
              </div>

              <Link
                href="/create"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-lux w-full"
                style={{ padding: "0.95rem 1.5rem", fontSize: "0.76rem" }}
              >
                <span>Créer mon invitation</span>
                <ArrowRight size={15} style={{ color: "#f0d999" }} />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2" style={{ gap: "0.65rem" }}>
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full font-semibold inline-flex items-center justify-center"
                style={{
                  gap: "0.4rem",
                  padding: "0.85rem 1rem",
                  fontSize: "0.76rem",
                  backgroundColor: "#ffffff",
                  color: "#1d120a",
                  border: "1px solid #dfd1ba",
                }}
              >
                <User size={14} />
                <span>Se connecter</span>
              </Link>
              <Link
                href="/create"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-lux"
                style={{ padding: "0.85rem 1rem", fontSize: "0.72rem" }}
              >
                <span>Créer</span>
                <ArrowRight size={14} style={{ color: "#f0d999" }} />
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
