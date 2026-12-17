"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";

interface PublicNavProps {
  onItemClick?: () => void;
  mobile?: boolean;
  user?: { id: string; role?: string } | null;
}

export function PublicNav({ onItemClick, mobile = false, user = null }: PublicNavProps) {
  const pathname = usePathname();

  const links = [
    { name: "Accueil", href: "/" },
    { name: "Invitations événementielles", href: "/invitations?cat=invitations" },
    { name: "Vœux & Célébrations", href: "/invitations?cat=voeux" },
    { name: "Mots doux", href: "/invitations?cat=mots_doux" },
    { name: "Espace Couple", href: "/invitations?cat=couple" },
    { name: "Formules", href: "/#tarifs" },
  ];

  if (mobile) {
    return (
      <nav className="flex flex-col gap-1.5 py-1">
        {links.map((link) => {
          const isActive = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={onItemClick}
              className={`flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-medium transition-all ${
                isActive
                  ? "bg-gray-100 text-gray-950 font-semibold"
                  : "text-gray-700 hover:bg-gray-50 hover:text-gray-950"
              }`}
            >
              <span>{link.name}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="flex items-center gap-0.5 bg-gray-100/70 p-1 rounded-full border border-gray-200/50 backdrop-blur-sm shadow-xs">
      {links.map((link) => {
        const isActive = pathname === link.href;

        return (
          <Link
            key={link.href}
            href={link.href}
            className={`px-3.5 py-1.5 rounded-full transition-all duration-200 text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 ${
              isActive
                ? "bg-white text-gray-900 font-semibold shadow-xs"
                : "text-gray-600 hover:text-gray-900 hover:bg-white/60"
            }`}
          >
            {link.name}
          </Link>
        );
      })}
    </nav>
  );
}
