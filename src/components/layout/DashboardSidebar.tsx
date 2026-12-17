"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  Home,
  Settings,
  ChevronDown,
  ChevronRight,
  Heart,
  Plus,
  MessageSquare,
} from "lucide-react";
import { useEvents } from "@/store/EventsContext";
import { ContactSupportButton } from "../ContactSupportButton";
import { SidebarHeading, sidebarIconClass, sidebarLinkClass } from "./DashboardFrame";
import { badgeLabel, trackRsvpEvents, useBadgeStore } from "@/store/BadgeStore";
import { detectPersonalKind } from "@/lib/personalCardMode";

export function DashboardSidebar() {
  const pathname = usePathname();
  const { events } = useEvents();
  const newRsvps = useBadgeStore((s) => s.newRsvps);
  const unreadMessages = useBadgeStore((s) => s.unreadMessages);
  const refreshBadges = useBadgeStore((s) => s.refresh);

  const eventIds = events.map((e) => e.id).join(",");
  useEffect(() => {
    if (eventIds) {
      trackRsvpEvents(eventIds.split(","));
    }
    refreshBadges();
  }, [eventIds, refreshBadges]);

  return (
    <>
      {/* NAVIGATION PRINCIPALE ÉPURÉE */}
      <div>
        <SidebarHeading>Mon Espace</SidebarHeading>
        <nav className="space-y-1">
          <SidebarLink href="/dashboard" icon={Home} label="Mes invitations" currentPath={pathname} exact />
          <SidebarLink href="/dashboard/new" icon={Plus} label="Nouvelle invitation" currentPath={pathname} />
          <SidebarLink href="/dashboard/cartes" icon={Heart} label="Vœux & Mots doux" currentPath={pathname} />
          <SidebarLink
            href="/dashboard/messages"
            icon={MessageSquare}
            label="Messagerie"
            currentPath={pathname}
            badge={badgeLabel(unreadMessages)}
          />
        </nav>
      </div>

      {/* MES ÉVÉNEMENTS */}
      {events.length > 0 && (
        <div>
          <SidebarHeading>Mes Événements</SidebarHeading>
          <nav className="space-y-1.5">
            {events.map((event) => {
              const isEventActive = pathname.includes(`/dashboard/events/${event.id}`);
              const isPersonal = Boolean(detectPersonalKind(event));

              return (
                <div key={event.id} className="space-y-1">
                  <Link
                    href={`/dashboard/events/${event.id}`}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      isEventActive
                        ? "bg-white text-gray-900 shadow-sm ring-1 ring-[#b8924a]/30"
                        : "text-gray-600 hover:bg-white hover:shadow-sm"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isEventActive ? "bg-[#b8924a]" : "bg-gray-300"
                        }`}
                      />
                      <span className="truncate">{event.name}</span>
                    </div>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {!isPersonal && !isEventActive && newRsvps[event.id] > 0 && (
                        <span
                          aria-label={`${newRsvps[event.id]} nouvelle(s) réponse(s)`}
                          className="min-w-[20px] text-center text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#E53935] text-white shadow-sm"
                        >
                          {badgeLabel(newRsvps[event.id])}
                        </span>
                      )}
                      {isPersonal ? (
                        <ChevronRight size={14} className="text-gray-400" />
                      ) : isEventActive ? (
                        <ChevronDown size={14} />
                      ) : (
                        <ChevronRight size={14} className="text-gray-400" />
                      )}
                    </span>
                  </Link>

                  {isEventActive && !isPersonal && (
                    <div className="pl-3 space-y-0.5 mt-1 border-l border-[#b8924a]/30 ml-5 pb-1.5">
                      <SubLink
                        href={`/dashboard/events/${event.id}`}
                        label="Aperçu"
                        currentPath={pathname}
                        exact
                      />
                      <SubLink
                        href={`/dashboard/events/${event.id}/invitations`}
                        label="Invités & Réponses"
                        currentPath={pathname}
                        badge={badgeLabel(newRsvps[event.id] ?? 0)}
                      />
                      <SubLink
                        href={`/dashboard/events/${event.id}/budget`}
                        label="Budget Planner"
                        currentPath={pathname}
                      />
                      <SubLink
                        href={`/dashboard/events/${event.id}/agenda`}
                        label="Agenda"
                        currentPath={pathname}
                      />
                      <SubLink
                        href="/dashboard/messages"
                        label="Messagerie"
                        currentPath={pathname}
                        badge={badgeLabel(unreadMessages)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>
      )}

      {/* COMPTE & SUPPORT */}
      <div className="mt-auto pt-4 border-t border-gray-100">
        <nav className="space-y-1">
          <SidebarLink href="/dashboard/settings" icon={Settings} label="Mon Profil" currentPath={pathname} />
          <div className="pt-1">
            <ContactSupportButton className="px-4 py-2.5 hover:bg-white hover:text-gray-900 hover:shadow-sm rounded-xl" />
          </div>
        </nav>
      </div>
    </>
  );
}

function SidebarLink({
  href,
  icon: Icon,
  label,
  currentPath,
  exact = false,
  badge,
}: {
  href: string;
  icon: any;
  label: string;
  currentPath: string;
  exact?: boolean;
  badge?: string;
}) {
  const isActive = exact
    ? currentPath === href
    : currentPath.startsWith(href) && href !== "/dashboard";
  const finalIsActive = isActive || (href === "/dashboard" && currentPath === "/dashboard");

  return (
    <Link href={href} className={sidebarLinkClass(finalIsActive)}>
      <span className="flex items-center gap-3 min-w-0">
        <Icon size={18} strokeWidth={1.6} className={sidebarIconClass(finalIsActive)} />
        <span className="truncate">{label}</span>
      </span>
      {badge ? (
        <span
          aria-label={`${badge} non lu(s)`}
          className={`min-w-[20px] text-center text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow-sm ${
            finalIsActive ? "bg-[#b8924a] text-[#241b13]" : "bg-[#E53935] text-white"
          }`}
        >
          {badge}
        </span>
      ) : (
        finalIsActive && <span className="w-1.5 h-1.5 rounded-full bg-[#b8924a] shrink-0" />
      )}
    </Link>
  );
}

function SubLink({
  href,
  label,
  currentPath,
  exact = false,
  badge,
}: {
  href: string;
  label: string;
  currentPath: string;
  exact?: boolean;
  badge?: string;
}) {
  const isActive = exact ? currentPath === href : currentPath === href;

  return (
    <Link
      href={href}
      className={`flex items-center justify-between px-3 py-1.5 text-[13px] font-medium rounded-lg transition-colors ${
        isActive
          ? "text-[#9a7209] font-semibold bg-[#b8924a]/10"
          : "text-gray-500 hover:text-gray-900 hover:bg-white"
      }`}
    >
      <span className="truncate">{label}</span>
      {badge && (
        <span className="min-w-[18px] text-center text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#E53935] text-white">
          {badge}
        </span>
      )}
    </Link>
  );
}
