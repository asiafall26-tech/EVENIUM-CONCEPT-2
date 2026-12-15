import type { Metadata } from "next";
import { headers } from "next/headers";
import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { RsvpDialogHost } from "@/components/invitations/RsvpDialog";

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
    const { data: event } = await admin
      .from("events")
      .select("id, name, type, date, time, location, status, invitation_model_id, invitation_title, format, invitation_content")
      .eq("id", id)
      .maybeSingle();

    if (!event || event.status === "pending_payment") {
      return {
        title: "Invitation Officielle",
        description: "Découvrez votre invitation officielle et confirmez votre présence.",
      };
    }

    const eventName = event.invitation_title || event.name || "notre célébration";
    const eventType = (event.type || "").toLowerCase();
    const isMotDoux = eventType.includes("mot doux") || eventType.includes("mots doux") || eventType.includes("mot_doux");
    const isCouple = eventType.includes("couple");
    const isVoeu = eventType.includes("vœu") || eventType.includes("voeu");

    // Formatter le titre personnalisé sans mettre Evenium en avant
    let title = `Vous êtes invités : ${eventName}`;
    if (isMotDoux) {
      title = eventName || "Un mot doux pour toi";
    } else if (isCouple) {
      title = eventName || "Une invitation secrète pour nous deux";
    } else if (isVoeu) {
      title = eventName || "Un vœu spécial pour toi";
    } else if (eventType.includes("mariage")) {
      const cleanName = eventName.replace(/^mariage\s*[·:\-]?\s*(de\s*)?/i, "").trim();
      title = `Vous êtes invités au mariage de ${cleanName || eventName}`;
    } else if (eventType.includes("anniversaire")) {
      const cleanName = eventName.replace(/^anniversaire\s*[·:\-]?\s*(de\s*)?/i, "").trim();
      title = `Vous êtes invités à l'anniversaire de ${cleanName || eventName}`;
    } else if (eventType.includes("bapt")) {
      const cleanName = eventName.replace(/^bapt[êe]me\s*[·:\-]?\s*(de\s*)?/i, "").trim();
      title = `Vous êtes invités au baptême de ${cleanName || eventName}`;
    } else if (eventType.includes("gala") || eventType.includes("soirée")) {
      title = `Invitation officielle · ${eventName}`;
    }

    // Date lisible
    let dateStr = "";
    if (event.date && event.date !== "À définir") {
      try {
        const rawDate = /^\d{4}-\d{2}-\d{2}$/.test(String(event.date).trim())
          ? `${String(event.date).trim()}T12:00:00`
          : event.date;
        const d = new Date(rawDate);
        if (!isNaN(d.getTime())) {
          dateStr = d.toLocaleDateString("fr-FR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          });
          // Première lettre en majuscule
          dateStr = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
        }
      } catch { }
    }

    // Description élégante adaptée au type
    const descParts: string[] = [];
    if (isMotDoux) {
      descParts.push("Touchez pour ouvrir votre mot doux.");
    } else if (isCouple) {
      descParts.push("Touchez pour découvrir votre invitation secrète.");
    } else if (isVoeu) {
      descParts.push("Touchez pour découvrir cette attention préparée pour vous.");
    } else {
      if (event.location && event.location !== "À définir") descParts.push(event.location);
      if (dateStr) descParts.push(dateStr);
      descParts.push("Ouvrez votre invitation officielle et confirmez votre présence.");
    }
    const description = descParts.join(" · ");

    // Image de prévisualisation : cadrage intelligent 1200×630 sans couper les portraits
    const imageUrl = `${baseUrl}/api/og/${id}?v=2`;

    const shareUrl = `${baseUrl}/invite/${id}`;
    const cleanSiteName = eventName.replace(/^mariage\s*[·:\-]?\s*(de\s*)?/i, "").trim() || eventName;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url: shareUrl,
        siteName: cleanSiteName,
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
  } catch (err) {
    console.warn("generateMetadata error in /invite/[id]/layout:", err);
    return {
      title: "Invitation Officielle",
      description: "Ouvrez votre invitation officielle et confirmez votre présence.",
    };
  }
}

export default function InviteLayout({ children }: Props) {
  return (
    <>
      {children}
      {/* Réponse d'un invité : numéro avec indicatif, puis message de remerciement de l'hôte (tous les modèles) */}
      <RsvpDialogHost />
    </>
  );
}
