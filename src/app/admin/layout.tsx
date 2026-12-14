import {
  LayoutDashboard as TabHome,
  CalendarHeart as TabEvents,
  Brush as TabModels,
  Music as TabSounds,
  LifeBuoy as TabSupport,
} from "lucide-react";
import { DashboardFrame } from "@/components/layout/DashboardFrame";
import { AdminSidebarNav } from "@/components/AdminSidebarNav";
import { UserMenu } from "@/components/ui/UserMenu";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { createClient } from "@/utils/supabase/server";
import { isSuperAdminEmail } from "@/lib/adminAuth";
import { redirect } from "next/navigation";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirectTo=/admin");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  // user_metadata est modifiable par l'utilisateur lui-même : il ne peut jamais donner le rôle admin
  const metaRole = user.user_metadata?.role === "admin" ? null : user.user_metadata?.role;
  const userRole = isSuperAdminEmail(user.email)
    ? "admin"
    : profile?.role || metaRole;

  if (userRole === "client") {
    redirect("/dashboard");
  } else if (userRole === "prestataire") {
    redirect("/prestataire");
  } else if (userRole !== "admin") {
    redirect("/dashboard");
  }

  const fullName =
    profile?.full_name ||
    user.user_metadata?.full_name ||
    user.email?.split("@")[0] ||
    "Admin";
  const initials =
    (fullName || "AD")
      .split(" ")
      .filter(Boolean)
      .map((n: string) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase() || "AD";

  return (
    <DashboardFrame
      mobileTabs={[
        { href: "/admin", label: "Accueil", icon: <TabHome size={20} />, exact: true },
        { href: "/admin/evenements", label: "Événements", icon: <TabEvents size={20} /> },
        { href: "/admin/modeles", label: "Modèles", icon: <TabModels size={20} /> },
        { href: "/admin/sons", label: "Sons", icon: <TabSounds size={20} /> },
        { href: "/admin/support", label: "Support", icon: <TabSupport size={20} />, badge: "pendingSupport" },
      ]}
      variant="light"
      sidebarVariant="dark"
      homeHref="/admin"
      badge="Admin"
      sidebar={<AdminSidebarNav dark={true} />}
      header={
        <div className="flex items-center gap-2 sm:gap-3 ml-auto">
          <NotificationBell role="admin" />
          <span className="hidden sm:block w-px h-7 bg-gray-200" />
          <UserMenu
            name={fullName}
            role="Administrateur"
            initials={initials}
            avatarColor="bg-[#241b13] text-[#b8924a] ring-2 ring-[#b8924a]/30"
            profileHref="/admin/settings"
          />
        </div>
      }
    >
      {children}
    </DashboardFrame>
  );
}
