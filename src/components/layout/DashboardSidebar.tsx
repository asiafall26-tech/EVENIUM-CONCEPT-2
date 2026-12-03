"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Home, Settings } from "lucide-react";
import { useEvents } from "@/store/EventsContext";
import { ContactSupportButton } from "../ContactSupportButton";
import { SidebarHeading, sidebarIconClass, sidebarLinkClass } from "./DashboardFrame";
import { badgeLabel, trackRsvpEvents, useBadgeStore } from "@/store/BadgeStore";

/** Menu du client : ses événements (invitation + réponses), son profil, le support. */
export function DashboardSidebar() {
  const pathname = usePathname();
  const { events } = useEvents();
  const newRsvps = useBadgeStore((s) => s.newRsvps);
  const refreshBadges = useBadgeStore((s) => s.refresh);

  // Nouvelles réponses des invités, pour chaque événement
  const eventIds = events.map((e) => e.id).join(",");
  useEffect(() => {
    if (!eventIds) return;
    trackRsvpEvents(eventIds.split(","));
    refreshBadges();
  }, [eventIds, refreshBadges]);

  return (
    <>
      <nav className="space-y-1">
        <SidebarLink href="/dashboard" icon={Home} label="Accueil" active={pathname === "/dashboard"} />
      </nav>

      {events.length > 0 && (
        <div>
          <SidebarHeading>Mes événements</SidebarHeading>
          <nav className="space-y-1">
            {events.map((event) => {
              const active = pathname.startsWith(`/dashboard/events/${event.id}`);
              const fresh = newRsvps[event.id] ?? 0;
              return (
                <div key={event.id}>
                  <Link
                    href={`/dashboard/events/${event.id}`}
                    className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${active ? "bg-white text-gray-900 shadow-sm ring-1 ring-[#b8924a]/30" : "text-gray-600 hover:bg-white hover:shadow-sm"}`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${active ? "bg-[#b8924a]" : "bg-gray-300"}`} />
                      <span className="truncate">{event.name}</span>
                    </span>
                    {!active && fresh > 0 && (
                      <span className="min-w-[20px] text-center text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#E53935] text-white">{badgeLabel(fresh)}</span>
                    )}
                  </Link>
                  {active && (
                    <div className="ml-6 pl-3 mt-1 mb-2 border-l border-[#b8924a]/30 space-y-0.5">
                      <SubLink href={`/dashboard/events/${event.id}`} label="Invitation" active={pathname === `/dashboard/events/${event.id}`} />
                      <SubLink href={`/dashboard/events/${event.id}/invitations`} label="Réponses" active={pathname.startsWith(`/dashboard/events/${event.id}/invitations`)} badge={fresh ? badgeLabel(fresh) : undefined} />
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>
      )}

      <div className="mt-auto pt-4 border-t border-gray-100 space-y-1">
        <SidebarLink href="/dashboard/settings" icon={Settings} label="Mon profil" active={pathname.startsWith("/dashboard/settings")} />
        <ContactSupportButton audience="client" label="Contacter le support" className="px-4 py-2.5 gap-3 hover:bg-white hover:text-gray-900 hover:shadow-sm rounded-xl" />
      </div>
    </>
  );
}

function SidebarLink({ href, icon: Icon, label, active }: { href: string; icon: any; label: string; active: boolean }) {
  return (
    <Link href={href} className={sidebarLinkClass(active)}>
      <span className="flex items-center gap-3">
        <Icon size={19} strokeWidth={1.6} className={sidebarIconClass(active)} /> {label}
      </span>
      {active && <span className="w-1.5 h-1.5 rounded-full bg-[#b8924a]" />}
    </Link>
  );
}

function SubLink({ href, label, active, badge }: { href: string; label: string; active: boolean; badge?: string }) {
  return (
    <Link href={href} className={`flex items-center justify-between px-3 py-1.5 text-[13px] font-medium rounded-lg transition-colors ${active ? "text-[#9a7209] font-semibold bg-[#b8924a]/10" : "text-gray-500 hover:text-gray-900 hover:bg-white"}`}>
      <span>{label}</span>
      {badge && <span className="min-w-[20px] text-center text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#E53935] text-white">{badge}</span>}
    </Link>
  );
}
