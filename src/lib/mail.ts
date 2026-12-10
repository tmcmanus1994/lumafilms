/*
 * Mail (handoff 1.9). nodemailer over Gmail SMTP, server-only.
 *
 * The brochure wording lives in Notion so Travelle can edit it without a
 * deploy. A built-in copy of the same wording is the fallback, because the one
 * rule that outranks everything is that an inquiry with an open date always
 * gets an email — a Notion outage must not swallow it.
 */
import nodemailer, { type Transporter } from "nodemailer";
import { getEmailTemplate, type TemplateBlock } from "./notion";
import { site } from "./site";
import { coverageText, formatTime, type Answers, type Ctx } from "./questionnaire-schema";

let transporter: Transporter | null = null;

function mailer(): Transporter {
  if (transporter) return transporter;
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new Error("GMAIL_USER / GMAIL_APP_PASSWORD are not set");
  transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
  });
  return transporter;
}

export async function sendMail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  await mailer().sendMail({
    from: `Luma Films <${process.env.GMAIL_USER}>`,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// --- fill-ins ---------------------------------------------------------------

export type Fills = {
  firstName: string;
  projectDate: string;
  brochureLink: string;
  schedulerLink: string;
};

/** "2027-06-12" → "June 12, 2027", the shape the template expects. */
export function formatProjectDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function applyFills(s: string, f: Fills): string {
  return s
    .replaceAll("{First client first name}", f.firstName)
    .replaceAll("{Project date}", f.projectDate)
    .replaceAll("{Brochure link}", f.brochureLink)
    .replaceAll("{Scheduler link}", f.schedulerLink);
}

// --- rendering --------------------------------------------------------------

function blocksToHtml(blocks: TemplateBlock[], f: Fills): string {
  const paras = blocks.map((spans) => {
    const inner = spans
      .map((s) => {
        let text = escapeHtml(applyFills(s.text, f)).replace(/\n/g, "<br/>");
        if (s.bold) text = `<strong>${text}</strong>`;
        if (s.italic) text = `<em>${text}</em>`;
        if (s.href) {
          const href = escapeHtml(applyFills(s.href, f));
          text = `<a href="${href}" style="color:#1c1917">${text}</a>`;
        }
        return text;
      })
      .join("");
    return `<p style="margin:0 0 16px">${inner}</p>`;
  });
  return wrapHtml(paras.join("\n"));
}

function blocksToText(blocks: TemplateBlock[], f: Fills): string {
  return blocks
    .map((spans) =>
      spans
        .map((s) => {
          const text = applyFills(s.text, f);
          // A bare link in plain text is more useful than hidden anchor text.
          return s.href && !text.includes(s.href) ? `${text} (${applyFills(s.href, f)})` : text;
        })
        .join("")
    )
    .join("\n\n")
    .trim();
}

function wrapHtml(body: string): string {
  return `<div style="font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.65;color:#1c1917;max-width:560px">
${body}
</div>`;
}

// --- the brochure email -----------------------------------------------------

/**
 * Built-in fallback, used when Notion can't be read. Deliberately the same
 * wording as the Notion row so a couple cannot tell which path sent it.
 */
function fallbackBrochure(f: Fills): { subject: string; html: string; text: string } {
  const subject = `${f.firstName}, your Luma Films brochure`;
  const lines = [
    `${f.firstName} — thank you for reaching out.`,
    `Your date, ${f.projectDate}, is open. Here is my full brochure, with every package and add-on:`,
    f.brochureLink,
    `Pick the package that fits and I'll take it from there. Nothing is charged today.`,
    `If you'd rather talk it through first, grab a time with me here: ${f.schedulerLink}`,
    `— Travelle, Luma Films`,
  ];
  const html = wrapHtml(
    lines
      .map((l) =>
        l.startsWith("http")
          ? `<p style="margin:0 0 16px"><a href="${escapeHtml(l)}" style="color:#1c1917">${escapeHtml(l)}</a></p>`
          : `<p style="margin:0 0 16px">${escapeHtml(l)}</p>`
      )
      .join("\n")
  );
  return { subject, html, text: lines.join("\n\n") };
}

/** The plain reply used in production when the Notion row is not Active yet —
 *  no brochure link, so an unapproved email never reaches a couple (1.9). */
function plainReply(f: Fills): { subject: string; html: string; text: string } {
  const subject = `${f.firstName}, I got your inquiry`;
  const lines = [
    `${f.firstName} — thank you for reaching out about ${f.projectDate}.`,
    `Your date is open. I'll follow up personally with my full brochure of films and packages.`,
    `If you'd like to talk it through sooner, grab a time with me here: ${f.schedulerLink}`,
    `— Travelle, Luma Films`,
  ];
  return { subject, html: wrapHtml(lines.map((l) => `<p style="margin:0 0 16px">${escapeHtml(l)}</p>`).join("\n")), text: lines.join("\n\n") };
}

/**
 * Builds the brochure email. Notion wording when it can be read and the row is
 * Active; in a preview always the brochure wording, so it can be tested before
 * Travelle ticks Active (handoff 1.9).
 */
export async function buildBrochureEmail(
  f: Fills,
  { isProduction }: { isProduction: boolean }
): Promise<{ subject: string; html: string; text: string; source: string }> {
  try {
    const tpl = await getEmailTemplate();
    if (isProduction && !tpl.active) {
      return { ...plainReply(f), source: "plain-reply (Notion row not Active)" };
    }
    if (tpl.subject && tpl.blocks.length > 0) {
      return {
        subject: applyFills(tpl.subject, f),
        html: blocksToHtml(tpl.blocks, f),
        text: blocksToText(tpl.blocks, f),
        source: "notion-template",
      };
    }
    return { ...fallbackBrochure(f), source: "fallback (Notion row empty)" };
  } catch (err) {
    console.error("[mail] template read failed, using fallback:", (err as Error).message);
    return { ...fallbackBrochure(f), source: "fallback (Notion unreadable)" };
  }
}

// --- notices to Travelle ----------------------------------------------------

export function inquiryNotice(input: {
  names: string;
  eventDate: string;
  venue: string;
  email: string;
  phone: string;
  leadSource: string;
  message: string;
  dateOpen: boolean;
  notionUrl?: string;
  degraded?: string;
}): { subject: string; html: string; text: string } {
  const flag = input.dateOpen ? "date open" : "DATE TAKEN — no brochure sent";
  const rows: [string, string][] = [
    ["Names", input.names],
    ["Wedding date", `${formatProjectDate(input.eventDate)} (${flag})`],
    ["Venue", input.venue],
    ["Email", input.email],
    ["Phone", input.phone || "—"],
    ["Heard about you via", input.leadSource],
    ["Message", input.message || "—"],
    ["Notion project", input.notionUrl || "— (not created, see below)"],
  ];
  if (input.degraded) rows.push(["⚠ Problem", input.degraded]);

  const subject = `New inquiry: ${input.names} — ${formatProjectDate(input.eventDate)}${input.dateOpen ? "" : " (DATE TAKEN)"}`;
  const html = wrapHtml(
    rows
      .map(([k, v]) => `<p style="margin:0 0 10px"><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</p>`)
      .join("\n")
  );
  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  return { subject, html, text };
}

export function pickNotice(input: {
  names: string;
  eventDate: string;
  packageName: string;
  addonNames: string[];
  total: number;
  notionUrl?: string;
  /** Set when this replaces an earlier pick: what they had before. */
  previous?: string;
}): { subject: string; html: string; text: string } {
  const rows: [string, string][] = [
    ["Names", input.names],
    ["Wedding date", formatProjectDate(input.eventDate)],
    ["Package", input.packageName],
    ["Add-ons", input.addonNames.length ? input.addonNames.join(", ") : "none"],
    ["Total", `$${input.total.toLocaleString()}`],
    ...(input.previous ? ([["Replaces", input.previous]] as [string, string][]) : []),
    ["Notion project", input.notionUrl || "—"],
  ];
  const verb = input.previous ? "Package CHANGED" : "Package picked";
  const subject = `${verb}: ${input.names} — ${input.packageName} ($${input.total.toLocaleString()})`;
  const html = wrapHtml(
    rows
      .map(([k, v]) => `<p style="margin:0 0 10px"><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</p>`)
      .join("\n")
  );
  return { subject, html, text: rows.map(([k, v]) => `${k}: ${v}`).join("\n") };
}

/**
 * "Questionnaire in" notice to Travelle: the few answers he'd want at a glance.
 * Everything else is in the Questionnaires row, and Claude writes the full
 * wedding day brief from it.
 */
export function questionnaireNotice(input: {
  names: string;
  eventDate: string;
  answers: Answers;
  ctx: Ctx;
  isUpdate: boolean;
  notionUrl?: string;
}): { subject: string; html: string; text: string } {
  const a = (id: string) => {
    const v = input.answers[id];
    return Array.isArray(v) ? v.join(", ") : v ?? "";
  };
  const rows: [string, string][] = [
    ["Names", input.names],
    ["Wedding date", formatProjectDate(input.eventDate)],
    ["Coverage", a("coverage") ? coverageText(a("coverage"), input.ctx.hours) : "-"],
    ["Ceremony", a("ceremonyTime") ? formatTime(a("ceremonyTime")) : "-"],
    ["Venue", a("venue") || "-"],
    ["Day-of contact", [a("dayOfContact"), a("dayOfPhone")].filter(Boolean).join(", ") || "-"],
    ["Notion project", input.notionUrl || "-"],
  ];
  const verb = input.isUpdate ? "Questionnaire updated" : "Questionnaire in";
  const subject = `${verb}: ${input.names}, ${formatProjectDate(input.eventDate)}`;
  const html = wrapHtml(
    rows
      .map(([k, v]) => `<p style="margin:0 0 10px"><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</p>`)
      .join("\n")
  );
  return { subject, html, text: rows.map(([k, v]) => `${k}: ${v}`).join("\n") };
}

/**
 * Where lead notices go. A malformed NOTIFY_EMAIL must never cost Travelle a
 * notice: a value with surrounding quotes, a display name, or no address at
 * all gave nodemailer "No recipients defined" and the notice silently failed.
 * Anything that doesn't look like an address falls back to site.email.
 */
export function notifyEmail(): string {
  const raw = (process.env.NOTIFY_EMAIL ?? "").trim().replace(/^["']|["']$/g, "").trim();
  // Accept a bare address or "Name <address>"; pull out the address either way.
  const addr = raw.match(/<([^>]+)>/)?.[1]?.trim() ?? raw;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) return addr;
  if (raw) console.warn("[mail] NOTIFY_EMAIL is not a usable address — sending notices to site.email instead");
  return site.email;
}
