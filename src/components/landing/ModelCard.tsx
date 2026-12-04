import Image from "next/image";
import Link from "next/link";
import { Eye, PlayCircle, FileImage, Sparkles, Heart } from "lucide-react";

type Kind = "animée" | "carte" | "voeu" | "mot_doux" | "couple";

interface ModelCardProps {
  name: string;
  image: string;
  kind: Kind;
  /** Petit sur-titre (catégorie ou collection) */
  eyebrow?: string;
  description?: string;
  /** Pastille en haut à droite (« Signature », « Nouveau »…) */
  badge?: string;
  /** Lien de toute la carte ; sans lien, `onPreview` rend l'image cliquable */
  href?: string;
  onPreview?: () => void;
  /** Boutons placés sous la carte (tunnel de création) */
  actions?: React.ReactNode;
  /** Version resserrée pour les grilles compactes */
  compact?: boolean;
  sizes?: string;
  priority?: boolean;
  className?: string;
}

/**
 * Présentation simple, moderne et esthétique d'un modèle d'invitation :
 * Image plein format épurée, badge flottant discret, typographie sobre et soignée.
 */
export default function ModelCard({
  name,
  image,
  kind,
  eyebrow,
  description,
  badge,
  href,
  onPreview,
  actions,
  compact = false,
  sizes = "(min-width: 1280px) 16vw, (min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw",
  priority,
  className = "",
}: ModelCardProps) {
  const visual = (
    <div className={`relative aspect-[4/5] w-full overflow-hidden bg-neutral-100 shadow-2xs ${compact ? "rounded-lg sm:rounded-xl" : "rounded-2xl"}`}>
      <Image
        src={image}
        alt={`Modèle d'invitation ${name}`}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
      />

      {/* Badges discrets et élégants */}
      <div className={`absolute flex items-center justify-between gap-1 z-10 pointer-events-none ${compact ? "top-1 sm:top-1.5 left-1 sm:left-1.5 right-1 sm:right-1.5" : "top-2.5 left-2.5 right-2.5"}`}>
        <span className={`min-w-0 overflow-hidden whitespace-nowrap [&>svg]:shrink-0 inline-flex items-center gap-1 rounded-full bg-white/95 backdrop-blur-md font-medium text-neutral-800 shadow-2xs border border-white/70 ${compact ? "px-1.5 py-0.5 text-[8px]" : "px-2.5 py-1 text-[10px]"}`}>
          {kind === "voeu" ? (
            <>
              <Sparkles size={compact ? 8 : 10} className="text-amber-500" />
              <span>Vœux</span>
            </>
          ) : kind === "mot_doux" ? (
            <>
              <Heart size={compact ? 8 : 10} className="text-rose-500 fill-rose-500" />
              <span>Mot doux</span>
            </>
          ) : kind === "couple" ? (
            <>
              <Heart size={compact ? 8 : 10} className="text-purple-500" />
              <span>Couple</span>
            </>
          ) : kind === "animée" ? (
            <>
              <PlayCircle size={compact ? 8 : 10} className="text-[#b8924a]" />
              <span>Vidéo</span>
            </>
          ) : (
            <>
              <FileImage size={compact ? 8 : 10} className="text-gray-600" />
              <span>Carte</span>
            </>
          )}
        </span>

        {badge && (
          <span className={`shrink-0 whitespace-nowrap rounded-full bg-neutral-900/90 backdrop-blur-md font-bold uppercase tracking-wide text-[#f5dfaa] shadow-2xs ${compact ? "px-1.5 py-0.5 text-[7px]" : "px-2 sm:px-2.5 py-1 text-[8px] sm:text-[9px]"}`}>
            {badge}
          </span>
        )}
      </div>

      {/* Survol élégant avec bouton Aperçu rapide */}
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/25 backdrop-blur-[1px] opacity-0 transition-opacity duration-300 group-hover:opacity-100 pointer-events-none">
        <span className="px-3.5 py-1.5 rounded-full bg-white text-neutral-900 text-xs font-semibold shadow-md flex items-center gap-1.5 transform scale-95 group-hover:scale-100 transition-transform duration-300">
          <Eye size={12} className="text-[#b8924a]" />
          <span>Aperçu</span>
        </span>
      </div>
    </div>
  );

  const caption = (
    <div className={compact ? "px-0.5 pt-1.5 pb-0.5" : "px-1.5 pt-3 pb-1.5"}>
      <div>
        {eyebrow && (
          <p className={`font-semibold uppercase tracking-wider text-[#9a7b38] mb-0.5 truncate ${compact ? "text-[8px] sm:text-[9px]" : "text-[10px]"}`}>
            {eyebrow}
          </p>
        )}
        <h3 className={`font-serif text-neutral-900 font-bold leading-snug transition-colors duration-200 group-hover:text-[#b8924a] line-clamp-2 min-h-[2.5em] ${compact ? "text-sm sm:text-[15px]" : "text-[17px] sm:text-lg"}`}>
          {name}
        </h3>
      </div>
    </div>
  );

  const cardStyle = `group relative flex flex-col bg-white border border-neutral-200/80 hover:border-[#b8924a]/60 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_28px_rgba(143,111,51,0.14)] transition-all duration-300 hover:-translate-y-1 ${compact ? "p-1 sm:p-1.5 rounded-xl" : "p-2 sm:p-2.5 rounded-3xl"} ${className}`;

  if (href) {
    return (
      <Link href={href} className={`${cardStyle} focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8924a]`}>
        {visual}
        {caption}
      </Link>
    );
  }

  return (
    <article className={cardStyle}>
      {onPreview ? (
        <button
          type="button"
          onClick={onPreview}
          aria-label={`Voir le modèle ${name}`}
          className="block w-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8924a] rounded-2xl"
        >
          {visual}
          {caption}
        </button>
      ) : (
        <>
          {visual}
          {caption}
        </>
      )}
      {actions && <div className="pt-2">{actions}</div>}
    </article>
  );
}
