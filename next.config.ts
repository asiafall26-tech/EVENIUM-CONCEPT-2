import type { NextConfig } from "next";
import fs from "fs";
import path from "path";

/** Modèles livrés avec le site : leurs médias sont servis directement par le CDN, sans passer par la route /m */
const LOCAL_MODELS = fs
  .readdirSync(path.join(process.cwd(), "public", "invitations"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^[a-z0-9-]+$/.test(d.name))
  .map((d) => d.name);
const MEDIA_EXT = "mp4|webm|jpg|jpeg|png|webp|avif|gif|svg|mp3|m4a|wav|ogg|woff2|woff|ttf|otf|css|js";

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
  // Espace client : invitation, réponses, budget, agenda, messagerie et attentions (vœux, mots doux, couple).
  // Les autres outils de gestion (prestataires, checklist, devis…) sont mis de côté pour le moment.
  async redirects() {
    return [
      { source: "/dashboard/events/:id/(prestataires|checklist|statistiques|participants|settings)", destination: "/dashboard/events/:id", permanent: false },
      { source: "/dashboard/events/:id/(prestataires|checklist|statistiques|participants|settings)/:path*", destination: "/dashboard/events/:id", permanent: false },
      { source: "/dashboard/devis", destination: "/dashboard", permanent: false },
      { source: "/dashboard/devis/:path*", destination: "/dashboard", permanent: false },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: `/m/:slug(${LOCAL_MODELS.join("|")})/:file(.+\\.(?:${MEDIA_EXT}))`,
          destination: "/invitations/:slug/:file",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  // Static invitation pages are edited in place: always revalidate them so purchased invitations get fixes immediately
  async headers() {
    return [
      {
        source: "/invitations/:model/index.html",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
      {
        // Vidéos, photos et musiques des modèles : gardées par le téléphone, revérifiées en arrière-plan
        source: `/(m|invitations)/:slug/:file(.+\\.(?:mp4|webm|jpg|jpeg|png|webp|avif|gif|svg|mp3|m4a|woff2|woff|ttf|otf))`,
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=604800" }],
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
