import { INCLUDED_IN_EVERY_PACKAGE } from "./copy";

/*
 * "Included in every package" — three icons with a hover card each.
 *
 * Phones have no hover, so there the detail sits under the label instead of in
 * a tooltip. Each item is focusable so the tooltip also opens from the
 * keyboard. Motion is transform/colour only and switches off under
 * prefers-reduced-motion.
 */

const ICONS: Record<(typeof INCLUDED_IN_EVERY_PACKAGE)[number]["icon"], React.ReactNode> = {
  // Video camera
  film: (
    <>
      <rect x="2.5" y="6.5" width="13" height="11" rx="2" />
      <path d="M15.5 10.5l5-3v9l-5-3" />
    </>
  ),
  // Phone with a play button — the social reel
  reel: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 9.5v5l4-2.5-4-2.5z" />
      <path d="M10.5 18.5h3" />
    </>
  ),
  // Cloud with a heart — kept safe, for good
  vault: (
    <>
      <path d="M7 18.5h10.5a4 4 0 000-8 5.5 5.5 0 00-10.6-1.6A4.3 4.3 0 007 18.5z" />
      <path d="M12 16.2l-1.9-1.9a1.2 1.2 0 011.7-1.7l.2.2.2-.2a1.2 1.2 0 011.7 1.7z" />
    </>
  ),
};

export default function IncludedIcons() {
  return (
    <ul className="grid grid-cols-3 gap-4 md:gap-10">
      {INCLUDED_IN_EVERY_PACKAGE.map((item) => (
        <li
          key={item.label}
          tabIndex={0}
          className="group relative flex flex-col items-center text-center outline-none"
        >
          <span
            className="flex h-16 w-16 items-center justify-center rounded-full border border-linen-dark bg-bone text-ink transition-all duration-300 ease-out group-hover:-translate-y-1 group-hover:scale-105 group-hover:border-ink group-hover:bg-ink group-hover:text-bone group-focus-visible:border-ink group-focus-visible:bg-ink group-focus-visible:text-bone motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-hover:scale-100 md:h-20 md:w-20"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
              className="h-7 w-7 transition-transform duration-300 ease-out group-hover:-rotate-6 motion-reduce:transition-none motion-reduce:group-hover:rotate-0 md:h-8 md:w-8"
            >
              {ICONS[item.icon]}
            </svg>
          </span>

          <span className="eyebrow mt-4 text-[11px] leading-snug md:text-[12px]">{item.label}</span>

          {/* Phones: the detail, inline. */}
          <span className="mt-1.5 text-[12px] leading-snug text-taupe md:hidden">{item.detail}</span>

          {/* Desktop: the same detail as a hover/focus card. */}
          <span
            role="tooltip"
            className="pointer-events-none absolute top-full z-20 mt-3 hidden w-60 translate-y-1 border border-ink bg-ink px-4 py-3 text-left text-[13px] leading-relaxed text-bone opacity-0 shadow-[0_14px_30px_-14px_rgba(28,25,23,0.5)] transition-all duration-200 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 motion-reduce:transition-none md:block"
          >
            <span aria-hidden className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-ink" />
            {item.detail}
          </span>
        </li>
      ))}
    </ul>
  );
}
