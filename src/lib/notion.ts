/*
 * Notion REST client for the Client System (handoff 1.3).
 *
 * Server-only. `fetch` against api.notion.com, no SDK. Every exported helper
 * throws on failure — callers decide what a failure means, because the one rule
 * that outranks everything here is that a lead is never dropped (handoff 1.1).
 */
import {
  BRAND,
  BROCHURE_TEMPLATE_PAGE_ID,
  NOTION_VERSION,
  db,
  option,
  prop,
} from "./notion-config";

const API = "https://api.notion.com/v1";

function token(): string {
  const t = process.env.NOTION_TOKEN;
  if (!t) throw new Error("NOTION_TOKEN is not set");
  return t;
}

/** Notion rejects IDs with the wrong dash shape depending on the endpoint. */
export const dashless = (id: string) => id.replace(/-/g, "");
export const dashed = (id: string) => {
  const d = dashless(id);
  if (d.length !== 32) return id;
  return `${d.slice(0, 8)}-${d.slice(8, 12)}-${d.slice(12, 16)}-${d.slice(16, 20)}-${d.slice(20)}`;
};

async function notion<T = Record<string, unknown>>(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token()}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    // Notion's message names the offending property, which is the single most
    // useful thing in the log when a name in notion-config has drifted.
    const detail = await res.text().catch(() => "");
    throw new Error(`Notion ${res.status} ${path}: ${detail.slice(0, 400)}`);
  }
  return (await res.json()) as T;
}

// --- property helpers -------------------------------------------------------

const title = (v: string) => ({ title: [{ text: { content: v.slice(0, 2000) } }] });
const rich = (v: string) => ({ rich_text: [{ text: { content: v.slice(0, 2000) } }] });
const select = (v: string) => ({ select: { name: v } });
const date = (v: string) => ({ date: { start: v } });
const checkbox = (v: boolean) => ({ checkbox: v });
const number = (v: number) => ({ number: v });
const relation = (ids: string[]) => ({ relation: ids.map((id) => ({ id: dashed(id) })) });

type NotionPage = { id: string; properties: Record<string, any>; url?: string };

const readTitle = (p: any) => (p?.title ?? []).map((t: any) => t.plain_text ?? "").join("");
const readRich = (p: any) => (p?.rich_text ?? []).map((t: any) => t.plain_text ?? "").join("");
const readSelect = (p: any) => p?.select?.name ?? "";
const readDate = (p: any) => p?.date?.start ?? "";
const readNumber = (p: any) => (typeof p?.number === "number" ? p.number : null);
const readCheckbox = (p: any) => p?.checkbox === true;
const readRelationIds = (p: any) => (p?.relation ?? []).map((r: any) => r.id as string);

// --- environment ------------------------------------------------------------

/** Preview and local submissions are marked so they can never be mistaken for
 *  real leads (handoff 1.1). */
export const isProduction = () => process.env.VERCEL_ENV === "production";
export const projectOrigin = () => (isProduction() ? option.originLive : option.originTest);
export const projectTitlePrefix = () => (isProduction() ? "" : "TEST ");

/** Today in America/Chicago — Travelle's timezone, so "today" in Notion means
 *  his today and not UTC's. */
export function todayCentral(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// --- clients ----------------------------------------------------------------

export async function findClientByEmail(email: string): Promise<string | null> {
  const res = await notion<{ results: NotionPage[] }>(
    `/data_sources/${db.clients.dataSource}/query`,
    {
      method: "POST",
      body: {
        page_size: 1,
        filter: {
          and: [
            { property: prop.client.email, email: { equals: email } },
            { property: prop.client.brand, select: { equals: BRAND } },
          ],
        },
      },
    }
  );
  return res.results[0]?.id ?? null;
}

export async function createClient(input: {
  names: string;
  email: string;
  phone?: string;
  leadSource: string;
}): Promise<string> {
  const properties: Record<string, unknown> = {
    [prop.client.name]: title(input.names),
    [prop.client.email]: { email: input.email },
    [prop.client.brand]: select(BRAND),
    [prop.client.leadSource]: select(input.leadSource),
  };
  if (input.phone) properties[prop.client.phone] = { phone_number: input.phone };

  const page = await notion<NotionPage>("/pages", {
    method: "POST",
    body: { parent: { type: "data_source_id", data_source_id: db.clients.dataSource }, properties },
  });
  return page.id;
}

// --- projects ---------------------------------------------------------------

export type Project = {
  id: string;
  names: string;
  eventDate: string;
  location: string;
  total: number | null;
  packageIds: string[];
  proposalCompleted: boolean;
  contractSigned: boolean;
  retainerPaid: boolean;
  url?: string;
};

function toProject(page: NotionPage): Project {
  const p = page.properties;
  return {
    id: page.id,
    names: readTitle(p[prop.project.title]).replace(/^TEST /, "").replace(/ Wedding$/, ""),
    eventDate: readDate(p[prop.project.eventDate]),
    location: readRich(p[prop.project.location]),
    total: readNumber(p[prop.project.total]),
    packageIds: readRelationIds(p[prop.project.package]),
    proposalCompleted: readCheckbox(p[prop.project.proposalCompleted]),
    contractSigned: readCheckbox(p[prop.project.contractSigned]),
    retainerPaid: readCheckbox(p[prop.project.retainerPaid]),
    url: page.url,
  };
}

export async function createProject(input: {
  names: string;
  eventDate: string;
  location: string;
  clientId: string;
  message?: string;
  raw?: Record<string, unknown>;
}): Promise<Project> {
  const children: unknown[] = [];
  if (input.message) {
    children.push(
      { object: "block", type: "heading_3", heading_3: { rich_text: [{ text: { content: "Their message" } }] } },
      { object: "block", type: "paragraph", paragraph: { rich_text: [{ text: { content: input.message.slice(0, 1900) } }] } }
    );
  }
  if (input.raw) {
    children.push(
      { object: "block", type: "heading_3", heading_3: { rich_text: [{ text: { content: "Raw submission" } }] } },
      {
        object: "block",
        type: "code",
        code: {
          language: "json",
          rich_text: [{ text: { content: JSON.stringify(input.raw, null, 2).slice(0, 1900) } }],
        },
      }
    );
  }

  const page = await notion<NotionPage>("/pages", {
    method: "POST",
    body: {
      parent: { type: "data_source_id", data_source_id: db.projects.dataSource },
      properties: {
        [prop.project.title]: title(`${projectTitlePrefix()}${input.names} Wedding`),
        [prop.project.brand]: select(BRAND),
        [prop.project.type]: select(option.projectType),
        [prop.project.stage]: { status: { name: option.projectStage } },
        [prop.project.stageDate]: date(todayCentral()),
        [prop.project.eventDate]: date(input.eventDate),
        [prop.project.location]: rich(input.location),
        [prop.project.client]: relation([input.clientId]),
        [prop.project.origin]: select(projectOrigin()),
        [prop.project.paymentMethod]: select(option.paymentMethod),
      },
      children,
    },
  });
  return toProject(page);
}

export async function getProject(projectId: string): Promise<Project | null> {
  try {
    const page = await notion<NotionPage>(`/pages/${dashed(projectId)}`);
    return toProject(page);
  } catch {
    return null;
  }
}

/**
 * A resubmission within a day is the same couple, not a second lead (handoff
 * 1.5 step 4) — someone pressing the button twice, or filling the form again
 * from a different device.
 */
export async function findRecentProject(
  clientId: string,
  eventDate: string
): Promise<Project | null> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const res = await notion<{ results: NotionPage[] }>(
    `/data_sources/${db.projects.dataSource}/query`,
    {
      method: "POST",
      body: {
        page_size: 1,
        filter: {
          and: [
            { property: prop.project.client, relation: { contains: dashed(clientId) } },
            { property: prop.project.eventDate, date: { equals: eventDate } },
            { timestamp: "created_time", created_time: { on_or_after: since } },
          ],
        },
      },
    }
  );
  const page = res.results[0];
  return page ? toProject(page) : null;
}

export async function updateProject(
  projectId: string,
  properties: Record<string, unknown>
): Promise<void> {
  await notion(`/pages/${dashed(projectId)}`, { method: "PATCH", body: { properties } });
}

/** Writes the brochure pick. Deliberately never touches `Luma stage` — stage
 *  changes belong to the automation outside this repo (handoff Appendix C). */
export async function saveProjectPick(input: {
  projectId: string;
  packageAndAddonIds: string[];
  total: number;
}): Promise<void> {
  await updateProject(input.projectId, {
    [prop.project.package]: relation(input.packageAndAddonIds),
    [prop.project.total]: number(input.total),
    [prop.project.proposalCompleted]: checkbox(true),
    [prop.project.nextActionDate]: date(todayCentral()),
  });
}

/**
 * One wedding per date: taken when any Luma Films project has that event date
 * with a signed contract or a paid retainer. Test rows and archived projects
 * don't hold a date (handoff 1.3).
 */
export async function isDateOpen(eventDate: string): Promise<boolean> {
  const res = await notion<{ results: NotionPage[] }>(
    `/data_sources/${db.projects.dataSource}/query`,
    {
      method: "POST",
      body: {
        page_size: 25,
        filter: {
          and: [
            { property: prop.project.brand, select: { equals: BRAND } },
            { property: prop.project.eventDate, date: { equals: eventDate } },
            { property: prop.project.origin, select: { does_not_equal: option.originTest } },
            { property: prop.project.stage, status: { does_not_equal: option.stageArchived } },
            {
              or: [
                { property: prop.project.contractSigned, checkbox: { equals: true } },
                { property: prop.project.retainerPaid, checkbox: { equals: true } },
              ],
            },
          ],
        },
      },
    }
  );
  return res.results.length === 0;
}

// --- packages ---------------------------------------------------------------

export type PackageRow = {
  id: string;
  name: string;
  type: string;
  price: number;
  included: string;
};

let packageCache: { at: number; rows: PackageRow[] } | null = null;
const PACKAGE_TTL_MS = 5 * 60 * 1000;

/** Prices live in Notion so a change shows up without a deploy (handoff 1.7).
 *  Cached for five minutes so a brochure view doesn't hit Notion every time. */
export async function listPackages(): Promise<PackageRow[]> {
  if (packageCache && Date.now() - packageCache.at < PACKAGE_TTL_MS) return packageCache.rows;

  const rows: PackageRow[] = [];
  let cursor: string | undefined;
  do {
    const res = await notion<{ results: NotionPage[]; next_cursor?: string; has_more: boolean }>(
      `/data_sources/${db.packages.dataSource}/query`,
      {
        method: "POST",
        body: {
          page_size: 100,
          start_cursor: cursor,
          filter: { property: prop.pkg.brand, select: { equals: BRAND } },
        },
      }
    );
    for (const page of res.results) {
      const p = page.properties;
      rows.push({
        id: page.id,
        name: readTitle(p[prop.pkg.name]),
        type: readSelect(p[prop.pkg.type]),
        price: readNumber(p[prop.pkg.price]) ?? 0,
        included: readRich(p[prop.pkg.included]),
      });
    }
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);

  packageCache = { at: Date.now(), rows };
  return rows;
}

// --- activity log -----------------------------------------------------------

/** Best-effort: the log is a record, never a reason to fail a request. */
export async function logActivity(action: string, projectId?: string): Promise<void> {
  try {
    const properties: Record<string, unknown> = {
      [prop.activity.action]: title(action),
      [prop.activity.brand]: select(BRAND),
      [prop.activity.sentBy]: select(option.sentBy),
      [prop.activity.time]: { date: { start: new Date().toISOString() } },
    };
    if (projectId) properties[prop.activity.project] = relation([projectId]);
    await notion("/pages", {
      method: "POST",
      body: {
        parent: { type: "data_source_id", data_source_id: db.activity.dataSource },
        properties,
      },
    });
  } catch (err) {
    console.error("[notion] activity log failed:", (err as Error).message);
  }
}

// --- questionnaires ----------------------------------------------------------

export type QuestionnaireRow = {
  id: string;
  key: string;
  brand: string;
  status: string;
  projectId: string | null;
  /** The answers last saved from the site, for pre-filling the form. */
  answersJson: string;
};

/** One questionnaire row, read by its page ID. Null when it doesn't exist. */
export async function getQuestionnaireRow(rowId: string): Promise<QuestionnaireRow | null> {
  let page: NotionPage;
  try {
    page = await notion<NotionPage>(`/pages/${dashed(rowId)}`);
  } catch {
    return null;
  }
  const p = page.properties;
  // A page ID from any other database must never open a questionnaire.
  if (!p[prop.questionnaire.key] || !p[prop.questionnaire.answersJson]) return null;
  return {
    id: page.id,
    key: readRich(p[prop.questionnaire.key]).trim(),
    brand: readSelect(p[prop.questionnaire.brand]),
    status: readSelect(p[prop.questionnaire.status]),
    projectId: readRelationIds(p[prop.questionnaire.project])[0] ?? null,
    answersJson: readRich(p[prop.questionnaire.answersJson]),
  };
}

export async function updateQuestionnaireRow(
  rowId: string,
  properties: Record<string, unknown>
): Promise<void> {
  await notion(`/pages/${dashed(rowId)}`, { method: "PATCH", body: { properties } });
}

/** Rich text longer than Notion's 2,000-character item limit, split into items. */
export const richLong = (v: string) => {
  const chunks: { text: { content: string } }[] = [];
  for (let i = 0; i < v.length && chunks.length < 100; i += 2000) {
    chunks.push({ text: { content: v.slice(i, i + 2000) } });
  }
  return { rich_text: chunks };
};

// --- email templates --------------------------------------------------------

export type EmailTemplate = { subject: string; blocks: TemplateBlock[]; active: boolean };
export type TemplateBlock = { text: string; href?: string; bold?: boolean; italic?: boolean }[];

/**
 * Reads the brochure email from Notion so Travelle can edit the wording without
 * a deploy (handoff 1.9). Only paragraphs, line breaks, bold, italic and links
 * are rendered; every other block type is ignored by design.
 */
export async function getEmailTemplate(
  pageId: string = BROCHURE_TEMPLATE_PAGE_ID
): Promise<EmailTemplate> {
  const page = await notion<NotionPage>(`/pages/${dashed(pageId)}`);
  const subject =
    readTitle(page.properties[prop.template.subject]) ||
    readRich(page.properties[prop.template.subject]);
  const active = readCheckbox(page.properties[prop.template.active]);

  const blocks: TemplateBlock[] = [];
  let cursor: string | undefined;
  do {
    const res = await notion<{ results: any[]; next_cursor?: string; has_more: boolean }>(
      `/blocks/${dashed(pageId)}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`
    );
    for (const b of res.results) {
      if (b.type !== "paragraph") continue;
      const spans = (b.paragraph?.rich_text ?? []).map((t: any) => ({
        text: t.plain_text ?? "",
        href: t.href ?? undefined,
        bold: t.annotations?.bold === true,
        italic: t.annotations?.italic === true,
      }));
      blocks.push(spans);
    }
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);

  return { subject, blocks, active };
}
