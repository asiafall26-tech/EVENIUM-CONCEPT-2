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
    <Reveal
      className={`text-center max-w-3xl mx-auto ${className}`}
      style={{ marginBottom: "clamp(2.25rem, 4.5vw, 3.75rem)" }}
    >
      <p
        className={`font-semibold uppercase ${
          dark ? "text-[#e7c97f]" : "text-[#8f6f33]"
        }`}
        style={{
          color: dark ? "#e7c97f" : "#8f6f33",
          fontSize: "0.72rem",
          letterSpacing: "0.28em",
          marginBottom: "0.85rem",
        }}
      >
        {eyebrow}
      </p>
      <h2
        className={`font-serif not-italic tracking-tight ${
          dark ? "text-[#fbf3e4]" : "text-[#1d120a]"
        }`}
        style={{
          color: dark ? "#fbf3e4" : "#1d120a",
          fontSize: "clamp(2.15rem, 5vw, 3.6rem)",
          lineHeight: 1.1,
        }}
      >
        {title}
      </h2>
      {lead && (
        <p
          className={`leading-relaxed ${
            dark ? "text-white/80" : "text-[#4f4134]"
          }`}
          style={{
            color: dark ? "rgba(243, 232, 214, 0.85)" : "#4f4134",
            marginTop: "1rem",
            fontSize: "clamp(0.95rem, 2vw, 1.1rem)",
          }}
        >
          {lead}
        </p>
      )}
    </Reveal>
  );
}
