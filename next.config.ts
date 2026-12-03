import type { NextConfig } from "next";

/** Identifiant de cette mise en ligne, fourni par Vercel (absent en local : rien n'est activé) */
const BUILD_VERSION = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || undefined;

const nextConfig: NextConfig = {
  // Limite de taille pour les Server Actions (permet d'importer/sauvegarder de gros modèles, photos, etc.)
  experimental: {
    serverActions: {
      bodySizeLimit: '50mb',
    },
  },
  // Chaque mise en ligne a son identifiant : un visiteur resté sur l'ancienne version est rechargé
  // sur la nouvelle à sa prochaine navigation (au lieu de garder l'ancien code)
  deploymentId: BUILD_VERSION,
  env: {
    NEXT_PUBLIC_BUILD_VERSION: BUILD_VERSION ?? "local",
  },
  // Espace client épuré : invitation, réponses et détails de l'événement seulement.
  // Les outils de gestion (budget, prestataires, checklist, devis, messagerie…) sont mis de côté pour le moment.
  async redirects() {
    return [
      { source: "/dashboard/events/:id/(budget|prestataires|checklist|statistiques|participants|messages|settings)", destination: "/dashboard/events/:id", permanent: false },
      { source: "/dashboard/events/:id/(budget|prestataires|checklist|statistiques|participants|messages|settings)/:path*", destination: "/dashboard/events/:id", permanent: false },
      { source: "/dashboard/(devis|messages|cartes)", destination: "/dashboard", permanent: false },
      { source: "/dashboard/(devis|messages|cartes)/:path*", destination: "/dashboard", permanent: false },
    ];
  },
  // Static invitation pages are edited in place: always revalidate them so purchased invitations get fixes immediately
  async headers() {
    return [
      {
        source: "/invitations/:model/index.html",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
      {
        protocol: 'https',
        hostname: 'mtokjpjajedhhdkgtegq.supabase.co',
      },
    ],
  },
};

export default nextConfig;
