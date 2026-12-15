import type { Metadata } from "next";
import { headers } from "next/headers";
import { getSupabaseAdmin } from "@/utils/supabase/admin";

interface Props {
  params: Promise<{ id: string }>;
  children: React.ReactNode;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") || headerList.get("host") || "evenium.app";
  const proto = headerList.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  const baseUrl = `${proto}://${host}`;

  try {
    const admin = getSupabaseAdmin();
    const { data: card } = await admin
      .from("cartes_virtuelles")
      .select("id, type, title, recipient_name, sender_name, occasion_name, payment_status")
      .eq("id", id)
      .maybeSingle();

    if (!card || card.payment_status === "pending") {
      return {
        title: "Une attention spéciale pour vous",
        description: "Ouvrez cette carte privée.",
      };
    }

    const isMot = card.type === "mot_doux";
    const isCouple = card.type === "invitation_couple";

    const title = isMot
      ? `Un mot doux pour ${card.recipient_name || "toi"}`
      : isCouple
        ? `Une invitation secrète pour ${card.recipient_name || "nous deux"}`
        : card.title || `Un vœu spécial pour ${card.recipient_name || "toi"}`;

    const description = isMot
      ? `De la part de ${card.sender_name || "quelqu'un qui pense à toi"} · Touchez pour ouvrir votre lettre.`
      : isCouple
        ? `De la part de ${card.sender_name || "votre partenaire"} · Touchez pour découvrir la surprise.`
        : `${card.occasion_name || "Vœu d'exception"} · De la part de ${card.sender_name || "un proche"}.`;

    const imageUrl = `${baseUrl}/api/og/${id}?v=2`;
    const shareUrl = `${baseUrl}/carte/${id}`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url: shareUrl,
        siteName: card.sender_name || "Evenium",
        images: [
          {
            url: imageUrl,
            secureUrl: imageUrl,
            type: "image/jpeg",
            width: 1200,
            height: 630,
            alt: title,
          },
        ],
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [imageUrl],
      },
    };
  } catch {
    return {
      title: "Une attention spéciale pour vous",
      description: "Touchez pour ouvrir votre carte.",
    };
  }
}

export default function CardViewLayout({ children }: Props) {
  return <>{children}</>;
}
