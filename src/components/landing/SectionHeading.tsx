import Reveal from "./Reveal";

/** En-tête de section grand format, ultra-épuré et lisible. */
export default function SectionHeading({
  eyebrow,
  title,
  lead,
  dark,
  className = "mb-14 md:mb-20",
}: {
  eyebrow: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <Reveal className={`text-center max-w-3xl mx-auto ${className}`}>
      <p
        className={`text-[11px] sm:text-xs font-semibold tracking-[0.28em] uppercase mb-4 ${
          dark ? "text-[#e7c97f]" : "text-[#8f6f33]"
        }`}
        style={{ color: dark ? "#e7c97f" : "#8f6f33" }}
      >
        {eyebrow}
      </p>
      <h2
        className={`font-serif not-italic text-4xl sm:text-5xl md:text-6xl leading-[1.1] tracking-tight ${
          dark ? "text-[#fbf3e4]" : "text-[#1d120a]"
        }`}
        style={{ color: dark ? "#fbf3e4" : "#1d120a" }}
      >
        {title}
      </h2>
      {lead && (
        <p
          className={`mt-5 text-base sm:text-lg leading-relaxed ${
            dark ? "text-white/80" : "text-[#4f4134]"
          }`}
          style={{ color: dark ? "rgba(243, 232, 214, 0.85)" : "#4f4134" }}
        >
          {lead}
        </p>
      )}
    </Reveal>
  );
}
