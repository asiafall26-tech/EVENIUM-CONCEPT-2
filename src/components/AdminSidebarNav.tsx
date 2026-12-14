"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
  Home,
  Calendar,
  FileText,
  Users,
  MessageSquare,
  Settings,
  Music,
  Brush,
  CreditCard,
} from "lucide-react";
import { SidebarHeading, sidebarIconClass, sidebarLinkClass } from "./layout/DashboardFrame";
import { getPendingDirectPaymentsCountAction } from "@/app/actions/paymentActions";
import { badgeLabel, useBadgeStore } from "@/store/BadgeStore";

type NavItem = {
  name: string;
  href: string;
  icon: typeof Home;
  badge?: string;
  urgent?: boolean;
};

export function AdminSidebarNav({ dark = true }: { dark?: boolean }) {
  const pathname = usePathname();
  const unreadCount = useBadgeStore((s) => s.unreadMessages);
  const pendingSupport = useBadgeStore((s) => s.pendingSupport);
  const [pendingPayments, setPendingPayments] = useState(0);

  useEffect(() => {
    getPendingDirectPaymentsCountAction().then(setPendingPayments).catch(() => {});
    const timer = setInterval(() => {
      getPendingDirectPaymentsCountAction().then(setPendingPayments).catch(() => {});
    }, 25000);
    return () => clearInterval(timer);
  }, []);

  const primaryLinks: NavItem[] = [
    { name: "Accueil", href: "/admin", icon: Home },
    { name: "Paiements", href: "/admin/paiements", icon: CreditCard, badge: badgeLabel(pendingPayments), urgent: true },
    { name: "Clients", href: "/admin/utilisateurs", icon: Users },
    { name: "Événements", href: "/admin/evenements", icon: Calendar },
  ];

  const contentLinks: NavItem[] = [
    { name: "Modèles", href: "/admin/modeles", icon: Brush },
    { name: "Audio", href: "/admin/sons", icon: Music },
  ];

  const systemLinks: NavItem[] = [
    { name: "Messages", href: "/admin/messages", icon: MessageSquare, badge: badgeLabel(unreadCount), urgent: true },
    { name: "Support", href: "/admin/support", icon: FileText, badge: badgeLabel(pendingSupport), urgent: true },
    { name: "Réglages", href: "/admin/settings", icon: Settings },
  ];

  const renderGroup = (title: string, items: NavItem[]) => (
    <div className="space-y-1">
      <SidebarHeading dark={dark}>{title}</SidebarHeading>
      {items.map((link) => {
        const isActive = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={
              dark
                ? isActive
                  ? "flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-200 bg-gradient-to-r from-[#b8924a] to-[#d9c08c] text-[#241b13] shadow-lg shadow-[#b8924a]/20"
                  : "flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-stone-200 hover:text-white hover:bg-white/[0.08]"
                : sidebarLinkClass(isActive, false)
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <link.icon
                size={18}
                strokeWidth={1.7}
                className={
                  dark
                    ? isActive
                      ? "text-[#241b13] shrink-0"
                      : "text-[#b8924a] shrink-0"
                    : sidebarIconClass(isActive, false)
                }
              />
              <span className="truncate">{link.name}</span>
            </div>
            {link.badge && (
              <span
                aria-label={`${link.badge} en attente`}
                className={`min-w-[20px] text-center text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                  isActive
                    ? "bg-[#241b13] text-[#b8924a]"
                    : link.urgent
                      ? "bg-[#E53935] text-white shadow-sm"
                      : dark
                        ? "bg-[#b8924a]/25 text-[#d9c08c]"
                        : "bg-[#b8924a]/20 text-[#8f6f33]"
                }`}
              >
                {link.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );

  return (
    <nav className="space-y-5">
      {renderGroup("Gestion", primaryLinks)}
      {renderGroup("Catalogue", contentLinks)}
      {renderGroup("Système", systemLinks)}
    </nav>
  );
}
