import Image from "next/image";
import Link from "next/link";
import { Eye } from "lucide-react";
import { modelPriceFcfa } from "@/lib/payments/pricing";

type Kind = "animée" | "carte" | "voeu" | "mot_doux" | "couple";

interface ModelCardProps {
  name: string;
  image: string;
  kind: Kind;
  /** Tarif effectif du modèle en FCFA (sinon barème par défaut du format) */
  priceFcfa?: number;
  /** Petit sur-titre (catégorie ou collection) */
  eyebrow?: string;
  description?: string;
  /** Pastille au-dessus du téléphone (« Nouveau »…) */
  badge?: string;
  /** Lien de toute la carte ; sans lien, `onPreview` rend le téléphone cliquable */
  href?: string;
  onPreview?: () => void;
  /** Boutons placés sous le modèle (tunnel de création) */
  actions?: React.ReactNode;
  /** Version resserrée pour les grilles compactes */
  compact?: boolean;
  sizes?: string;
  priority?: boolean;
  className?: string;
}

const KIND_LABEL: Record<Kind, string> = {
  "animée": "Animée",
  carte: "Carte",
  voeu: "Vœux",
  mot_doux: "Mot doux",
  couple: "Couple",
};

/**
 * Un modèle présenté dans un téléphone : exactement ce que l'invité verra en ouvrant son lien.
 * Sous l'écran, l'événement · le format, puis le nom.
 */
export default function ModelCard({
  name,
  image,
  kind,
  priceFcfa,
  eyebrow,
  badge,
  href,
  onPreview,
  actions,
  compact = false,
  sizes = "(min-width: 1280px) 16vw, (min-width: 1024px) 20vw, (min-width: 640px) 30vw, 46vw",
  priority,
  className = "",
}: ModelCardProps) {
  const kindLabel = KIND_LABEL[kind] ?? "";
  const effectivePrice = typeof priceFcfa === "number" && Number.isFinite(priceFcfa) ? priceFcfa : modelPriceFcfa(kind);
  const priceText = `${effectivePrice.toLocaleString("fr-FR")} F`;
  const meta = [eyebrow, kindLabel, priceText].filter((x, i, a) => x && a.indexOf(x) === i).join(" · ");

  const phone = (
    <div className="relative w-full">
      {badge && (
        <span
          className="absolute z-20 whitespace-nowrap rounded-full uppercase font-bold"
          style={{
            top: compact ? "-0.45rem" : "-0.6rem",
            right: compact ? "-0.3rem" : "-0.5rem",
            fontSize: compact ? "0.55rem" : "0.62rem",
            letterSpacing: "0.16em",
            padding: compact ? "0.2rem 0.55rem" : "0.28rem 0.75rem",
            background: "linear-gradient(115deg, #c9a04e 0%, #f3dfaa 50%, #d4af57 100%)",
            color: "#170f09",
            boxShadow: "0 6px 14px -8px rgba(143, 111, 51, 0.7)",
          }}
        >
          {badge}
        </span>
      )}

      {/* Boîtier */}
      <div
        className="relative transition-transform duration-500 ease-out group-hover:-translate-y-1.5"
        style={{
          padding: compact ? "4px" : "6px",
          borderRadius: compact ? "1.15rem" : "1.85rem",
          background: "linear-gradient(160deg, #3a2716 0%, #150d07 55%, #2a1c10 100%)",
          boxShadow: "0 0 0 1px rgba(201, 164, 94, 0.45), 0 26px 40px -26px rgba(21, 13, 7, 0.75)",
        }}
      >
        {/* Écran */}
        <div
          className="relative w-full overflow-hidden bg-neutral-200"
          style={{ aspectRatio: "9 / 16", borderRadius: compact ? "0.85rem" : "1.45rem" }}
        >
          <Image
            src={image}
            alt={`Modèle d'invitation ${name}`}
            fill
            sizes={sizes}
            priority={priority}
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
          />
          {/* Encoche */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 rounded-full bg-black/90"
            style={{ top: compact ? "5px" : "8px", width: "30%", height: compact ? "7px" : "11px" }}
          />
          {/* Survol : ouvrir */}
          <span className="absolute inset-0 flex items-end justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
            style={{ background: "linear-gradient(0deg, rgba(21,13,7,0.55) 0%, transparent 45%)", paddingBottom: compact ? "0.6rem" : "1.1rem" }}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 text-neutral-900 font-semibold shadow-md"
              style={{ fontSize: compact ? "0.62rem" : "0.74rem", padding: compact ? "0.25rem 0.6rem" : "0.4rem 0.9rem" }}
            >
              <Eye size={compact ? 11 : 13} className="text-[#b8924a]" />
              Ouvrir
            </span>
          </span>
          {/* Barre d'accueil */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 rounded-full bg-white/70"
            style={{ bottom: compact ? "4px" : "7px", width: "34%", height: "3px" }}
          />
        </div>
      </div>
    </div>
  );

  const caption = (
    <div className="text-center" style={{ paddingTop: compact ? "0.6rem" : "1rem" }}>
      {meta && (
        <p className="uppercase truncate" style={{ fontSize: compact ? "0.6rem" : "0.68rem", fontWeight: 600, letterSpacing: "0.18em", color: "#8f6f33" }}>
          {meta}
        </p>
      )}
      <h3
        className="font-serif line-clamp-2 transition-colors duration-200 group-hover:text-[#8f6f33]"
        style={{ marginTop: "0.2rem", fontSize: compact ? "0.98rem" : "clamp(1.1rem, 2.2vw, 1.25rem)", lineHeight: 1.2, color: "#1d120a", fontWeight: 500 }}
      >
        {name}
      </h3>
    </div>
  );

  const wrap = `group relative flex flex-col ${className}`;

  if (href) {
    return (
      <Link href={href} className={`${wrap} rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8924a]`} style={{ paddingTop: badge ? "0.7rem" : 0 }}>
        {phone}
        {caption}
      </Link>
    );
  }

  return (
    <article className={`${wrap} h-full`} style={{ paddingTop: badge ? "0.7rem" : 0 }}>
      {onPreview ? (
        <button
          type="button"
          onClick={onPreview}
          aria-label={`Voir le modèle ${name}`}
          className="block w-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8924a] rounded-2xl"
        >
          {phone}
          {caption}
        </button>
      ) : (
        <>
          {phone}
          {caption}
        </>
      )}
      {/* mt-auto : boutons alignés d'une carte à l'autre, même si les titres n'ont pas la même longueur */}
      {actions && <div className="mt-auto" style={{ paddingTop: compact ? "0.5rem" : "0.75rem" }}>{actions}</div>}
    </article>
  );
}
