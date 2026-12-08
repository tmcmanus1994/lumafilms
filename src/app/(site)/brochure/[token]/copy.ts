import type { PackageKey } from "@/lib/notion-config";

/*
 * Brochure copy. Package features are Appendix A of
 * docs/client-system-handoff.md, word for word. Prices are NOT here — they come
 * from Notion, so a price change shows up without a deploy.
 */

export type PackageCopy = {
  tagline: string;
  lead?: string;
  features: string[];
  featured?: boolean;
  image: string;
};

export const PACKAGE_COPY: Record<PackageKey, PackageCopy> = {
  rosie: {
    tagline: "Cute + Short",
    features: [
      "Your 3–5 minute cinematic film — the story of your day, edited to be watched a hundred times",
      "6 hours of coverage, filmed in 4K",
      "Your Instagram reel, delivered within 48 hours",
      "Licensed music and the real sound of your day woven in",
      "Delivered in your private Luma gallery — yours forever",
    ],
    image: "/images/pets/rosie-package.jpg",
  },
  binx: {
    tagline: "Simple + Fun",
    lead: "Everything in Rosie, plus:",
    features: [
      "Your 5–7 minute cinematic film",
      "8 hours of coverage",
      "Your full ceremony — every word, every vow, clean multi-camera audio",
      "Drone coverage of you and your venue",
    ],
    featured: true,
    image: "/images/pets/binx-package.jpg",
  },
  boujee: {
    tagline: "The Whole Story",
    lead: "Everything in Binx, plus:",
    features: [
      "Your 7–9 minute cinematic film",
      "10 hours of coverage",
      "Second shooter — nothing gets missed",
      "Every speech and moment — toasts, first dance, shoe game, all of it",
      "Engagement film session before the big day",
      "All raw footage — every second we filmed",
    ],
    image: "/images/pets/boujee-package.jpg",
  },
};

/**
 * Included in every package — the icon strip under the header (Travelle,
 * 2026-12-08). `icon` picks the drawing in IncludedIcons.tsx.
 */
export const INCLUDED_IN_EVERY_PACKAGE = [
  {
    icon: "film",
    label: "Highlight Film",
    detail: "Your cinematic film — the story of your day, edited to be watched a hundred times.",
  },
  {
    icon: "reel",
    label: "48-Hour Teaser Reel",
    detail: "A reel-style teaser made for social media, in your hands within 48 hours of your wedding day.",
  },
  {
    icon: "vault",
    label: "Lifetime Storage",
    detail: "Every film lives in your private Luma gallery — yours forever.",
  },
] as const;

/**
 * Reference films a couple can watch before choosing.
 *
 * `vertical` sets a 9:16 frame (the teaser is a vertical social reel).
 * `poster` is a local thumbnail; without one the Vimeo thumbnail is used.
 */
export const REFERENCE_FILMS: {
  label: string;
  caption: string;
  vimeo: string;
  vertical: boolean;
  poster?: string;
}[] = [
  {
    label: "The Highlight Film",
    caption: "What your cinematic film feels like — the story of the day, start to finish.",
    vimeo: "https://vimeo.com/981748105",
    vertical: false,
  },
  {
    label: "The Full Ceremony",
    caption: "Every word and every vow, multi-camera with clean audio. Included in Binx and Boujee.",
    vimeo: "https://vimeo.com/1231145521",
    vertical: false,
  },
  {
    label: "The 48-Hour Teaser",
    caption: "Made for social, in every package — yours within two days.",
    vimeo: "https://vimeo.com/872868062",
    vertical: true,
    poster: "/images/brochure/teaser-thumb.jpg",
  },
];

/**
 * Add-ons with a photo become feature cards at the top of "Make It Yours";
 * the rest are listed below them. Matched by keyword in the Notion name, so a
 * small rename in Notion doesn't drop the photo.
 */
export const ADDON_IMAGES: { match: RegExp; src: string; alt: string }[] = [
  {
    match: /speech/i,
    src: "/images/brochure/every-speech.jpg",
    alt: "A groomsman giving a toast at the reception",
  },
  {
    match: /second shooter|additional shooter/i,
    src: "/images/brochure/second-shooter.jpg",
    alt: "A bride looking over her bouquet",
  },
  {
    match: /ceremony/i,
    src: "/images/brochure/full-ceremony.jpg",
    alt: "A couple walking back up the aisle under flowering trees",
  },
  {
    match: /usb/i,
    src: "/images/brochure/usb-keepsake.jpg",
    alt: "An engraved walnut USB keepsake box",
  },
];

export const addonImage = (name: string) => ADDON_IMAGES.find((img) => img.match.test(name));

/** Draft wording, pending Travelle's approval (handoff 1.7 / 2.5). */
export const CONFIRMATION =
  "Got it. I'll review your pick and send your contract, usually the same day. Nothing is charged today.";

export const TRAVEL_DISCLAIMER =
  "Travel: venues within 50 miles of Little Rock are included. Beyond that, travel is $1 per mile, added to your final invoice — nothing to select here.";
