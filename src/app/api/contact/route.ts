import { NextResponse } from "next/server";
import {
  createClient,
  createProject,
  findClientByEmail,
  findRecentProject,
  isDateOpen,
  isProduction,
  logActivity,
  type Project,
} from "@/lib/notion";
import { LEAD_SOURCES, option } from "@/lib/notion-config";
import { brochureUrl } from "@/lib/brochure-token";
import {
  buildBrochureEmail,
  formatProjectDate,
  inquiryNotice,
  notifyEmail,
  sendMail,
} from "@/lib/mail";
import { site } from "@/lib/site";

/*
 * Lead intake (handoff 1.5).
 *
 * Order: Notion writes first, then the two emails in parallel.
 *
 * The rule that outranks everything: never drop a lead. If Notion is down the
 * full lead goes to the function log AND to Travelle's notice email, and the
 * couple still gets a 200 — a lead that reached a human is a lead that was not
 * lost. A 502 comes back only when Notion failed and the notice failed too.
 */
export const runtime = "nodejs";

type Body = {
  date?: string;
  names?: string;
  email?: string;
  phone?: string;
  venue?: string;
  leadSource?: string;
  message?: string;
  /** Honeypot — a real person never fills this. */
  company?: string;
  /** Milliseconds between the form mounting and submitting. */
  elapsedMs?: number;
};

// Per-IP rate limit. In-memory, so it is per lambda instance — enough to stop
// a form-spam loop, and deliberately not a security boundary.
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 500) hits.clear(); // crude ceiling, never grows unbounded
  return recent.length > RATE_LIMIT;
}

/** "Jess and Marcus" → "Jess". Also handles "&" and ",". */
function firstNameOf(names: string): string {
  const first = names.split(/\s+and\s+|\s*&\s*|\s*,\s*/i)[0]?.trim() ?? names.trim();
  return first.split(/\s+/)[0] || first;
}

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // 1. Validate, honeypot, rate limit.
  if (body.company) {
    console.log("[lead] honeypot filled — dropped");
    return NextResponse.json({ ok: true }); // look identical to a real success
  }
  if (typeof body.elapsedMs === "number" && body.elapsedMs < 3000) {
    console.log("[lead] submitted in under 3s — dropped");
    return NextResponse.json({ ok: true });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many submissions" }, { status: 429 });
  }
  if (!body.date?.trim() || !body.names?.trim() || !body.email?.trim()) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // 2. Normalize.
  const names = body.names.trim();
  const email = body.email.trim().toLowerCase();
  const eventDate = body.date.trim().slice(0, 10);
  const venue = body.venue?.trim() || "Still deciding";
  const phone = body.phone?.trim() || "";
  const message = body.message?.trim() || "";
  const leadSource = (LEAD_SOURCES as readonly string[]).includes(body.leadSource ?? "")
    ? (body.leadSource as string)
    : option.leadSourceDefault;
  const firstName = firstNameOf(names);

  const lead = { names, email, eventDate, venue, phone, leadSource, message, ip };

  // 3–5. Notion. A failure here degrades the request rather than ending it.
  let project: Project | null = null;
  let dateOpen = true;
  let degraded: string | undefined;

  try {
    const clientId =
      (await findClientByEmail(email)) ?? (await createClient({ names, email, phone, leadSource }));

    project =
      (await findRecentProject(clientId, eventDate)) ??
      (await createProject({
        names,
        eventDate,
        location: venue,
        clientId,
        message,
        raw: lead,
      }));

    dateOpen = await isDateOpen(eventDate);
  } catch (err) {
    degraded = `Notion write failed: ${(err as Error).message}`;
    console.error("[lead] NOTION FAILED — lead follows so it is never lost:", JSON.stringify(lead));
  }

  // 6–9. Emails in parallel. The couple's brochure only goes out when we have a
  // project to point it at and the date is actually open.
  const notice = inquiryNotice({
    names,
    eventDate,
    venue,
    email,
    phone,
    leadSource,
    message,
    dateOpen,
    notionUrl: project?.url,
    degraded,
  });

  const sendNotice = sendMail({ to: notifyEmail(), ...notice });

  // Production links go to the canonical domain. Anywhere else, the link opens
  // on the deployment the form was submitted from, so a preview test reaches a
  // brochure page that actually exists on that preview.
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const linkBase = isProduction() || !host ? site.url : `https://${host}`;

  const sendCouple = (async () => {
    if (!project) return "skipped (no Notion project)";
    if (!dateOpen) {
      await logActivity("Date conflict: brochure not sent", project.id);
      return "skipped (date taken)";
    }
    const built = await buildBrochureEmail(
      {
        firstName,
        projectDate: formatProjectDate(eventDate),
        brochureLink: brochureUrl(project.id, linkBase),
        schedulerLink: site.schedulerUrl,
      },
      { isProduction: isProduction() }
    );
    await sendMail({ to: email, subject: built.subject, html: built.html, text: built.text });
    await logActivity("Brochure email sent", project.id);
    return built.source;
  })();

  const [noticeResult, coupleResult] = await Promise.allSettled([sendNotice, sendCouple]);

  if (noticeResult.status === "rejected") {
    console.error("[lead] notice email failed:", noticeResult.reason);
  }
  if (coupleResult.status === "rejected") {
    console.error("[lead] brochure email failed:", coupleResult.reason);
    if (project) await logActivity("Brochure email FAILED to send", project.id);
  }

  // 9. Optional second destination, kept working from the old route.
  const webhook = process.env.LEAD_WEBHOOK_URL;
  if (webhook) {
    try {
      await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "lumaweddingfilms.co", submittedAt: new Date().toISOString(), ...lead }),
      });
    } catch (err) {
      console.error("[lead] webhook delivery failed:", (err as Error).message);
    }
  }

  // 10. The lead is only truly lost if Notion failed AND Travelle wasn't told.
  // This message is read by a couple, so it stays in Travelle's voice — the
  // diagnostic detail is in the log above, not on her screen.
  if (!project && noticeResult.status === "rejected") {
    return NextResponse.json({ error: "Something went wrong on my end" }, { status: 502 });
  }

  return NextResponse.json({ ok: true, dateOpen });
}
