/*
 * The wedding day questionnaire (Travelle, 2026-12-09).
 *
 * One form for every package, merged from the six HoneyBook questionnaires and
 * approved as "Questionnaire (all packages)" in the Notion Templates database.
 * It shows only the questions that fit what the couple booked:
 *
 * - Coverage start times follow the package's hours (6, 8 or 10).
 * - Drone rules: Binx and Boujee, which include drone coverage.
 * - Extra films: Boujee, or the Every Speech & Moment add-on.
 * - USB address: the Engraved USB Keepsake add-on.
 *
 * This file is shared by the page (to render), and by /api/questionnaire (to
 * validate and to map each answer onto its Notion property). Keep it free of
 * server-only imports.
 */

export type Answers = Record<string, string | string[]>;

/** What the couple booked, worked out from their project in Notion. */
export type Ctx = {
  /** Coverage hours. 0 when the package is unknown: coverage becomes free text. */
  hours: number;
  drone: boolean;
  extraFilms: boolean;
  usb: boolean;
  /** False when the project has no package in Notion (a manual or HoneyBook booking). */
  known: boolean;
};

export type Option = { value: string; label: string };

type Base = {
  id: string;
  label: string;
  help?: string;
  placeholder?: string;
  /** The Notion property this answer is written to. */
  prop: string;
  required?: boolean | ((c: Ctx) => boolean);
  show?: (a: Answers, c: Ctx) => boolean;
};

export type Question =
  | (Base & { kind: "text" | "long" | "phone" | "time" | "coverage" })
  | (Base & { kind: "choice" | "multi"; options: Option[] });

export type Section = {
  eyebrow: string;
  title: string;
  intro?: string;
  show?: (c: Ctx) => boolean;
  questions: Question[];
};

const yesNo: Option[] = [
  { value: "Yes", label: "Yes" },
  { value: "No", label: "No" },
];

const is = (id: string, value: string) => (a: Answers) => a[id] === value;

export const SECTIONS: Section[] = [
  {
    eyebrow: "The Basics",
    title: "About the two of you",
    questions: [
      { id: "fullNames", kind: "text", prop: "Full names", label: "Your full names", required: true },
      { id: "howMet", kind: "long", prop: "How they met", label: "How did you two meet, and when?", required: true },
      {
        id: "instagram",
        kind: "text",
        prop: "Instagram",
        label: "Your Instagram handles",
        help: "So I can tag you in your 48-hour reel.",
        placeholder: "@you, @them",
      },
      { id: "venue", kind: "text", prop: "Venue", label: "Venue name and address", required: true },
      {
        id: "insideOutside",
        kind: "choice",
        prop: "Inside or outside",
        label: "Is the venue inside, outside, or both?",
        required: true,
        options: [
          { value: "Inside", label: "Inside" },
          { value: "Outside", label: "Outside" },
          { value: "Both", label: "Both" },
        ],
      },
      {
        id: "gettingReady",
        kind: "text",
        prop: "Getting ready",
        label: "Where will you each be getting ready, if different from the venue?",
      },
      {
        id: "dayOfContact",
        kind: "text",
        prop: "Day-of contact",
        label: "Day-of contact name",
        help: "Someone I can call or text if I have trouble getting to the venue or get lost.",
        required: true,
      },
      { id: "dayOfPhone", kind: "phone", prop: "Day-of phone", label: "Day-of contact phone number", required: true },
    ],
  },
  {
    eyebrow: "Your Timeline",
    title: "How the day runs",
    questions: [
      { id: "coverage", kind: "coverage", prop: "Coverage", label: "When should my coverage start?", required: true },
      { id: "ceremonyTime", kind: "time", prop: "Ceremony time", label: "Ceremony start time", required: true },
      {
        id: "firstLook",
        kind: "choice",
        prop: "First look",
        label: "Will you do a first look before the ceremony?",
        required: true,
        options: yesNo,
      },
      {
        id: "firstLookTime",
        kind: "time",
        prop: "First look time",
        label: "Around what time?",
        show: is("firstLook", "Yes"),
      },
      { id: "receptionTime", kind: "time", prop: "Reception time", label: "Reception start time" },
      {
        id: "exit",
        kind: "choice",
        prop: "Exit",
        label: "Is there a special exit or getaway planned, like a sparkler exit?",
        options: yesNo,
      },
      {
        id: "exitDetails",
        kind: "text",
        prop: "Exit details",
        label: "Around what time, and what kind?",
        show: is("exit", "Yes"),
      },
      {
        id: "runOfShow",
        kind: "long",
        prop: "Run of show",
        label: "Anything else on your schedule I should know about?",
        help: "A rough run of show is perfect: getting ready, portraits, ceremony, cocktail hour, entrances, dinner, dances, cake, toasts.",
      },
    ],
  },
  {
    eyebrow: "Shots & Moments",
    title: "What matters most",
    questions: [
      {
        id: "howClose",
        kind: "choice",
        prop: "How close",
        label: "How close would you like me to be during the ceremony, first dance and other intimate moments?",
        required: true,
        options: [
          { value: "Close all day", label: "As close as possible all day, to capture the most detail" },
          { value: "Close except ceremony", label: "As close as possible, except during the ceremony" },
          { value: "Close except first dance", label: "As close as possible, except during the first dance" },
          {
            value: "Close except ceremony and first dance",
            label: "As close as possible, except during the ceremony and first dance",
          },
        ],
      },
      { id: "howCloseNotes", kind: "text", prop: "How close notes", label: "Anything to add about that?" },
      { id: "specialMoments", kind: "long", prop: "Special moments", label: "Any special moments planned outside the ceremony?" },
      {
        id: "mustCapture",
        kind: "long",
        prop: "Must capture",
        label: "Any specific people, details or items you want captured?",
      },
      { id: "photographer", kind: "text", prop: "Photographer", label: "Who is your photographer?", required: true },
      {
        id: "droneRules",
        kind: "text",
        prop: "Drone rules",
        label: "Are there any filming or drone rules at your venue?",
        show: (_a, c) => c.drone,
      },
    ],
  },
  {
    eyebrow: "Audio & Mics",
    title: "So every word is clear",
    questions: [
      { id: "dj", kind: "choice", prop: "DJ", label: "Will there be a DJ?", required: true, options: yesNo },
      {
        id: "djContact",
        kind: "text",
        prop: "DJ contact",
        label: "DJ name and contact info",
        help: "You can send it later if you don't have it yet.",
        show: is("dj", "Yes"),
      },
      {
        id: "soundboard",
        kind: "choice",
        prop: "Soundboard",
        label: "Will there be a soundboard or speaker for a microphone?",
        options: yesNo,
        show: is("dj", "No"),
      },
      {
        id: "coupleMics",
        kind: "choice",
        prop: "Couple mics",
        label: "Is each of you comfortable wearing a small lapel mic?",
        required: true,
        options: [
          { value: "Both of us", label: "Yes, both of us" },
          { value: "One of us", label: "Only one of us" },
          { value: "No", label: "No" },
        ],
      },
      {
        id: "coupleMicWho",
        kind: "text",
        prop: "Couple mic who",
        label: "Which one of you?",
        show: is("coupleMics", "One of us"),
      },
      {
        id: "officiantMic",
        kind: "choice",
        prop: "Officiant mic",
        label: "Is your officiant comfortable wearing a small lapel mic?",
        required: true,
        options: [
          { value: "Yes", label: "Yes" },
          { value: "No", label: "No" },
          { value: "Not sure yet", label: "Not sure yet" },
        ],
      },
      {
        id: "privateVows",
        kind: "choice",
        prop: "Private vows",
        label: "Will you read private vows or letters before the ceremony, and would you like them filmed?",
        required: true,
        options: [
          { value: "Yes film them", label: "Yes, please film them" },
          { value: "Yes do not film", label: "Yes, but don't film them" },
          { value: "No", label: "No" },
        ],
      },
      {
        id: "toasts",
        kind: "choice",
        prop: "Toasts",
        label: "Will there be toasts or speeches?",
        required: true,
        options: [
          { value: "Yes", label: "Yes, please film them" },
          { value: "No", label: "No" },
        ],
      },
      {
        id: "toastCount",
        kind: "choice",
        prop: "Toast count",
        label: "How many people will give a toast or speech?",
        show: is("toasts", "Yes"),
        options: ["1", "2", "3", "4", "5", "6+"].map((v) => ({ value: v, label: v })),
      },
    ],
  },
  {
    eyebrow: "Extra Films",
    title: "Moments as their own videos",
    show: (c) => c.extraFilms,
    questions: [
      {
        id: "separateVideos",
        kind: "multi",
        prop: "Separate videos",
        label: "Which moments would you like as their own separate videos?",
        help: "Check all that apply.",
        options: [
          { value: "First dance", label: "First dance" },
          { value: "Parent dances", label: "Parent dances" },
          { value: "First look", label: "First look" },
          { value: "Toasts and speeches", label: "Toasts and speeches" },
        ],
      },
      {
        id: "otherSeparateVideos",
        kind: "long",
        prop: "Other separate videos",
        label: "Any other moments you'd like as their own videos?",
      },
    ],
  },
  {
    eyebrow: "Delivery",
    title: "Your keepsake",
    show: (c) => c.usb,
    questions: [
      {
        id: "usbAddress",
        kind: "text",
        prop: "USB address",
        label: "Where should we mail your engraved USB?",
        required: (c) => c.known,
      },
    ],
  },
  {
    eyebrow: "Anything Else",
    title: "Last thing",
    questions: [
      { id: "otherRequests", kind: "long", prop: "Other requests", label: "Any other requests, comments or questions?" },
    ],
  },
];

export const CLOSING = [
  "Thank you so much for letting me be part of your day! I'm so excited and can't wait.",
  "There's no rush, but having your schedule a few days ahead really helps me plan. Thank you again!",
];

// --- helpers ------------------------------------------------------------------

export const sectionVisible = (s: Section, c: Ctx) => (s.show ? s.show(c) : true);

export const questionVisible = (q: Question, a: Answers, c: Ctx) => (q.show ? q.show(a, c) : true);

export const isRequired = (q: Question, c: Ctx) =>
  typeof q.required === "function" ? q.required(c) : q.required === true;

/** Every question the couple can see right now, in order. */
export function visibleQuestions(a: Answers, c: Ctx): Question[] {
  return SECTIONS.filter((s) => sectionVisible(s, c)).flatMap((s) =>
    s.questions.filter((q) => questionVisible(q, a, c))
  );
}

/** "16:30" → "4:30 PM". Anything that isn't HH:MM is returned as typed. */
export function formatTime(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm.trim();
  const h = Number(m[1]);
  const min = m[2];
  if (h > 23) return hhmm.trim();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${h < 12 ? "AM" : "PM"}`;
}

const toHHMM = (mins: number) =>
  `${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

/**
 * Start times every 30 minutes from 10:00 AM, up to the last start whose
 * coverage still ends by midnight. The label shows the end time, which fixes
 * the HoneyBook lists that ended on "12:00 PM" when they meant midnight.
 */
export function coverageOptions(hours: number): Option[] {
  if (!hours) return [];
  const out: Option[] = [];
  for (let start = 10 * 60; start + hours * 60 <= 24 * 60; start += 30) {
    const end = start + hours * 60;
    const endLabel = end === 24 * 60 ? "12:00 AM (midnight)" : formatTime(toHHMM(end));
    out.push({ value: toHHMM(start), label: `${formatTime(toHHMM(start))} to ${endLabel}` });
  }
  return out;
}

/** The text that goes into Notion's Coverage field and the brief. */
export function coverageText(value: string, hours: number): string {
  if (!hours) return value.trim();
  const opt = coverageOptions(hours).find((o) => o.value === value);
  return opt ? `${opt.label} (${hours} hours)` : value.trim();
}
