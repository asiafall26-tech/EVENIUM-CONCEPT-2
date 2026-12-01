import Reveal from "./Reveal";

/** En-tête de section épuré et doux, sans traits ni ornements superflus. */
export default function SectionHeading({
  eyebrow,
  title,
  lead,
  dark,
  className = "mb-12 md:mb-16",
}: {
  eyebrow: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <Reveal className={`text-center max-w-2xl mx-auto ${className}`}>
      <p
        className={`text-[11px] font-semibold tracking-[0.26em] uppercase mb-3.5 ${
          dark ? "text-[#e7c97f]" : "text-[#8f6f33]"
        }`}
        style={{ color: dark ? "#e7c97f" : "#8f6f33" }}
      >
        {eyebrow}
      </p>
      <h2
        className={`font-serif not-italic text-3xl md:text-5xl leading-[1.15] tracking-tight ${
          dark ? "text-[#fbf3e4]" : "text-[#1d120a]"
        }`}
        style={{ color: dark ? "#fbf3e4" : "#1d120a" }}
      >
        {title}
      </h2>
      {lead && (
        <p
          className={`mt-4 text-sm sm:text-base md:text-lg leading-relaxed ${
            dark ? "text-white/80" : "text-[#4f4134]"
          }`}
          style={{ color: dark ? "rgba(243, 232, 214, 0.86)" : "#4f4134" }}
        >
          {lead}
        </p>
      )}
    </Reveal>
  );
}
