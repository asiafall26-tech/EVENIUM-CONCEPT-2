"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { useBadgeStore } from "@/store/BadgeStore";

/** Raccourci compact dans l'en-tête du dashboard client (desktop & mobile) avec pastille non lus. */
export function HeaderMessagesLink({ href = "/dashboard/messages" }: { href?: string }) {
  const pathname = usePathname();
  const unread = useBadgeStore((s) => s.unreadMessages);
  const isActive = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      title="Boîte de messagerie"
      aria-label={unread > 0 ? `Messagerie (${unread} non lus)` : "Messagerie"}
      className={`relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-full text-xs font-semibold border transition-all ${
        isActive
          ? "bg-[#241b13] text-[#f0d999] border-[#241b13]"
          : "bg-white text-gray-700 border-gray-200 hover:border-[#b8924a]/60 hover:text-gray-950"
      }`}
    >
      <MessageSquare size={16} className={isActive ? "text-[#d9c08c]" : "text-[#8f6f33]"} />
      <span className="hidden sm:inline">Messagerie</span>
      {unread > 0 && (
        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E53935] text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

/** Bouton pilule Messagerie pour les vues d'accueil et d'événement du dashboard client. */
export function MessagesPillButton({
  href = "/dashboard/messages",
  label = "Ma messagerie",
  className = "",
}: {
  href?: string;
  label?: string;
  className?: string;
}) {
  const unread = useBadgeStore((s) => s.unreadMessages);

  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#e4d8c4] bg-[#faf7f2] text-xs font-bold text-[#241b13] hover:border-[#b8924a] hover:bg-white transition-all ${className}`}
    >
      <MessageSquare size={15} className="text-[#8f6f33]" />
      <span>{label}</span>
      {unread > 0 && (
        <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#E53935] text-white text-[10px] font-bold flex items-center justify-center">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
