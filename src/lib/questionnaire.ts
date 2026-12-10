/*
 * Server side of the wedding day questionnaire.
 *
 * The link is /questionnaire/{row id}.{key}. Claude creates the Questionnaires
 * row in Notion 30 days before the wedding with a random key, and builds the
 * link from the two. The row ID lets the site read the row directly (no
 * database query), and the key is what makes the link private: a row ID alone
 * opens nothing.
 */
import { timingSafeEqual } from "node:crypto";
import { BRAND, packageKey, option, prop } from "./notion-config";
import {
  getProject,
  getQuestionnaireRow,
  listPackages,
  richLong,
  todayCentral,
  type Project,
  type QuestionnaireRow,
} from "./notion";
import {
  coverageOptions,
  coverageText,
  formatTime,
  isRequired,
  visibleQuestions,
  SECTIONS,
  type Answers,
  type Ctx,
} from "./questionnaire-schema";

const ID_RE = /^[0-9a-f]{32}$/;
const KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

export function parseLink(link: string): { rowId: string; key: string } | null {
  const [rowId, key] = decodeURIComponent(link ?? "").split(".");
  if (!rowId || !key || !ID_RE.test(rowId) || !KEY_RE.test(key)) return null;
  return { rowId, key };
}

function sameKey(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const PACKAGE_HOURS = { rosie: 6, binx: 8, boujee: 10 } as const;

/** What the couple booked, from the packages and add-ons on their project. */
export async function contextFor(project: Project): Promise<{ ctx: Ctx; packageName: string }> {
  const rows = await listPackages();
  const bare = (id: string) => id.replace(/-/g, "");
  const picked = rows.filter((r) => project.packageIds.some((id) => bare(id) === bare(r.id)));
  const pkg = picked.find((r) => r.type === option.packageType);
  const addons = picked.filter((r) => r.type === option.addonType);

  if (!pkg) {
    // A manual or HoneyBook booking with no package in Notion: ask everything,
    // coverage as free text, and nothing package-specific is required.
    return { ctx: { hours: 0, drone: true, extraFilms: true, usb: true, known: false }, packageName: "" };
  }

  const key = packageKey(pkg.name);
  const statedHours = Number(/(\d+)\s*hours?/i.exec(pkg.included)?.[1] ?? 0);
  const hours = statedHours || (key ? PACKAGE_HOURS[key] : 0);
  const hasAddon = (re: RegExp) => addons.some((a) => re.test(a.name));

  return {
    ctx: {
      hours,
      drone: key === "binx" || key === "boujee" || hasAddon(/drone/i),
      extraFilms: key === "boujee" || hasAddon(/speech|moment/i),
      usb: hasAddon(/usb|keepsake/i),
      known: true,
    },
    packageName: pkg.name,
  };
}

export type LoadedQuestionnaire = {
  row: QuestionnaireRow;
  project: Project;
  ctx: Ctx;
  packageName: string;
  answers: Answers;
  /** True once the wedding date has passed: the form is closed. */
  closed: boolean;
};

/** Everything the page and the API need, or null for any link that doesn't check out. */
export async function loadQuestionnaire(link: string): Promise<LoadedQuestionnaire | null> {
  const parsed = parseLink(link);
  if (!parsed) return null;

  const row = await getQuestionnaireRow(parsed.rowId);
  if (!row || !row.key || !sameKey(row.key, parsed.key)) return null;
  if (row.brand && row.brand !== BRAND) return null;
  if (!row.projectId) return null;

  const project = await getProject(row.projectId);
  if (!project) return null;

  const { ctx, packageName } = await contextFor(project);

  let answers: Answers = {};
  try {
    const parsedAnswers = row.answersJson ? JSON.parse(row.answersJson) : {};
    if (parsedAnswers && typeof parsedAnswers === "object") answers = parsedAnswers as Answers;
  } catch {
    answers = {};
  }

  const closed = Boolean(project.eventDate) && project.eventDate < todayCentral();
  return { row, project, ctx, packageName, answers, closed };
}

// --- saving -------------------------------------------------------------------

const MAX_TEXT = 2000;

export type BuildResult =
  | { ok: true; properties: Record<string, unknown>; clean: Answers }
  | { ok: false; missing: string[] };

/**
 * Validates the answers against what this couple can see, and maps each one
 * onto its Notion property. Never trusts the browser: hidden questions are
 * cleared, choices must be one of the listed options, and text is trimmed and
 * capped.
 */
export function buildProperties(raw: unknown, ctx: Ctx): BuildResult {
  const input: Answers = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === "string") input[k] = v.slice(0, MAX_TEXT);
      else if (Array.isArray(v)) input[k] = v.filter((x): x is string => typeof x === "string").slice(0, 20);
    }
  }

  // Choices first, so follow-up questions are judged on valid answers only.
  const allQuestions = SECTIONS.flatMap((s) => s.questions);
  const clean: Answers = {};
  for (const q of allQuestions) {
    const v = input[q.id];
    if (q.kind === "choice") {
      if (typeof v === "string" && q.options.some((o) => o.value === v)) clean[q.id] = v;
    } else if (q.kind === "multi") {
      if (Array.isArray(v)) clean[q.id] = v.filter((x) => q.options.some((o) => o.value === x));
    } else if (q.kind === "coverage" && ctx.hours) {
      if (typeof v === "string" && coverageOptions(ctx.hours).some((o) => o.value === v)) clean[q.id] = v;
    } else if (typeof v === "string") {
      clean[q.id] = v.trim();
    }
  }

  const visible = visibleQuestions(clean, ctx);
  const visibleIds = new Set(visible.map((q) => q.id));
  for (const id of Object.keys(clean)) if (!visibleIds.has(id)) delete clean[id];

  const missing = visible
    .filter((q) => isRequired(q, ctx))
    .filter((q) => {
      const v = clean[q.id];
      return Array.isArray(v) ? v.length === 0 : !v;
    })
    .map((q) => q.label);
  if (missing.length) return { ok: false, missing };

  const rich = (v: string) => ({ rich_text: v ? [{ text: { content: v.slice(0, MAX_TEXT) } }] : [] });

  // Every answer field is written, visible or not, so a changed answer (say
  // the DJ question going from Yes to No) clears what no longer applies.
  const properties: Record<string, unknown> = {};
  for (const q of allQuestions) {
    const v = clean[q.id];
    switch (q.kind) {
      case "choice":
        properties[q.prop] = { select: typeof v === "string" && v ? { name: v } : null };
        break;
      case "multi":
        properties[q.prop] = { multi_select: (Array.isArray(v) ? v : []).map((name) => ({ name })) };
        break;
      case "phone":
        properties[q.prop] = { phone_number: typeof v === "string" && v ? v.slice(0, 40) : null };
        break;
      case "time":
        properties[q.prop] = rich(typeof v === "string" ? formatTime(v) : "");
        break;
      case "coverage":
        properties[q.prop] = rich(typeof v === "string" ? coverageText(v, ctx.hours) : "");
        break;
      default:
        properties[q.prop] = rich(typeof v === "string" ? v : "");
    }
  }

  properties[prop.questionnaire.status] = { select: { name: option.questionnaireSubmitted } };
  properties[prop.questionnaire.submittedAt] = { date: { start: new Date().toISOString() } };
  // A new or changed submission always gets a fresh brief.
  properties[prop.questionnaire.briefDone] = { checkbox: false };
  properties[prop.questionnaire.answersJson] = richLong(JSON.stringify(clean));

  return { ok: true, properties, clean };
}
