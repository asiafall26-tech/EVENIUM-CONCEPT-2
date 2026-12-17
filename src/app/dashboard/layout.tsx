import { Home as TabHome, MessageSquare as TabMessages, User as TabUser } from "lucide-react";
import { DashboardFrame } from "@/components/layout/DashboardFrame";
import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { UserMenu } from "@/components/ui/UserMenu";
import { HeaderMessagesLink } from "@/components/messaging/DashboardMessagesButton";
import { createClient } from "@/utils/supabase/server";
import { isSuperAdminEmail } from "@/lib/adminAuth";
import { redirect } from "next/navigation";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?redirectTo=/dashboard');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role')
    .eq('id', user.id)
    .maybeSingle();

  const userRole = profile?.role || user.user_metadata?.role || (isSuperAdminEmail(user.email) ? 'admin' : null);

  if (userRole === 'prestataire') {
    redirect('/prestataire');
  }

  const fullName = profile?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || "Organisateur";
  const initials = (fullName || "OR")
    .split(' ')
    .filter(Boolean)
    .map((n: string) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase() || "OR";

  return (
    <DashboardFrame
      mobileTabs={[
        { href: "/dashboard", label: "Accueil", icon: <TabHome size={21} />, exact: true },
        { href: "/dashboard/messages", label: "Messagerie", icon: <TabMessages size={21} />, badge: "unreadMessages" },
        { href: "/dashboard/settings", label: "Compte", icon: <TabUser size={21} /> },
      ]}
      homeHref="/dashboard"
      badge="Client"
      sidebar={<DashboardSidebar />}
      header={
        <>
          <div className="flex-1" />
          <div className="flex items-center gap-2 sm:gap-4">
            {userRole === 'admin' && (
              <a
                href="/admin"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#D4AF37]/15 text-[#8f6f33] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/25 transition-all cursor-pointer"
                title="Accéder au panneau d'administration Evenium"
              >
                <span>Panneau Admin ⚡</span>
              </a>
            )}
            <HeaderMessagesLink href="/dashboard/messages" />
            <NotificationBell role="client" />
            <span className="hidden sm:block w-px h-8 bg-gray-100" />
            <UserMenu
              name={fullName}
              role={profile?.role === 'prestataire' ? "Prestataire" : "Organisateur"}
              initials={initials}
              avatarColor="bg-[#241b13] text-[#b8924a] ring-2 ring-[#b8924a]/30"
              profileHref="/dashboard/settings"
            />
          </div>
        </>
      }
    >
      {children}
    </DashboardFrame>
  );
}
