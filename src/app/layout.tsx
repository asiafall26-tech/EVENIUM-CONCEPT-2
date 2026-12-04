import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Jost, Parisienne, Pinyon_Script, Playfair_Display } from "next/font/google";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const jost = Jost({
  variable: "--font-jost",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const parisienne = Parisienne({
  variable: "--font-parisienne",
  subsets: ["latin"],
  weight: "400",
});

// Calligraphie des pages publiques (titres d'accent)
const pinyon = Pinyon_Script({
  variable: "--font-pinyon",
  subsets: ["latin"],
  weight: "400",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fbf7f0",
};

export const metadata: Metadata = {
  title: "Evenium | Plateforme d'organisation événementielle",
  description: "Créez, personnalisez et gérez votre événement de A à Z avec Evenium.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Evenium",
  },
};

import { Providers } from "@/components/Providers";
import UpdateWatcher from "@/components/UpdateWatcher";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${cormorant.variable} ${jost.variable} ${parisienne.variable} ${pinyon.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-background text-foreground">
        <Providers>
          {children}
        </Providers>
        <UpdateWatcher />
      </body>
    </html>
  );
}
