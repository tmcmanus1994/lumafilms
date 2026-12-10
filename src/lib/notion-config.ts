/*
 * Notion Client System: IDs, property names and option names.
 *
 * These are not secrets — the token is. Everything here comes from Appendix B
 * of docs/client-system-handoff.md, which is the contract between this repo and
 * the Notion workspace.
 *
 * A wrong property or option name makes Notion reject the write, so nothing
 * here should be edited to "look right" — change it only to match what the
 * workspace actually has. `npm run verify:notion` checks every name below
 * against the live workspace and names anything that has drifted.
 */

/** Notion API version. From 2025-09-03 on, rows are created against a data
 *  source rather than a database, and queries go to /v1/data_sources/{id}/query. */
export const NOTION_VERSION = "2025-09-03";

export const db = {
  clients: {
    database: "42d8b73d981b81ef93d4cf163537de90",
    dataSource: "42d8b73d-981b-81b7-9a11-000b05912ea8",
  },
  projects: {
    database: "42d8b73d981b81419dbfe0ab5f39e725",
    dataSource: "42d8b73d-981b-819a-a688-000bed04c424",
  },
  packages: {
    database: "42d8b73d981b81068727cd82cf377306",
    dataSource: "42d8b73d-981b-8130-812f-000b1c0f1381",
  },
  activity: {
    database: "42d8b73d981b815296c1eb988b1092cb",
    dataSource: "42d8b73d-981b-81f5-a394-000b46dd458a",
  },
  templates: {
    database: "42d8b73d981b81dc82d2f0a3abe78eb3",
    dataSource: "42d8b73d-981b-8175-8ee8-000b5f672c9f",
  },
  questionnaires: {
    database: "4328b73d981b81eb9c34e0d4b4deda94",
    dataSource: "4328b73d-981b-8101-839c-000b1227ad1e",
  },
} as const;

/** The brochure email template row (handoff 1.9). */
export const BROCHURE_TEMPLATE_PAGE_ID = "42f8b73d-981b-810b-90e7-fbcb0e591b2f";

/** Every row the site touches is scoped to this brand. */
export const BRAND = "Luma Films";

export const prop = {
  client: {
    name: "Name",
    email: "Email",
    phone: "Phone",
    brand: "Brand",
    leadSource: "Lead source",
  },
  project: {
    title: "Project",
    brand: "Brand",
    type: "Type",
    stage: "Luma stage",
    stageDate: "Stage date",
    eventDate: "Event date",
    location: "Location",
    client: "Client",
    origin: "Origin",
    paymentMethod: "Payment method",
    package: "Package",
    total: "Total",
    proposalCompleted: "Proposal completed",
    nextActionDate: "Next action date",
    // Read-only from the site's point of view — isDateOpen and the brochure
    // states read these; nothing here ever writes them.
    callBooked: "Call booked",
    contractSigned: "Contract signed",
    retainerPaid: "Retainer paid",
  },
  pkg: {
    name: "Name",
    brand: "Brand",
    type: "Type",
    price: "Price",
    included: "What is included",
  },
  activity: {
    action: "Action",
    brand: "Brand",
    project: "Project",
    sentBy: "Sent by",
    time: "Time",
  },
  template: {
    subject: "Subject",
    active: "Active",
  },
  // The answer fields are named in src/lib/questionnaire-schema.ts, next to
  // the question each one stores. These are the bookkeeping fields.
  questionnaire: {
    name: "Name",
    project: "Project",
    brand: "Brand",
    status: "Status",
    key: "Key",
    submittedAt: "Submitted at",
    briefDone: "Brief done",
    answersJson: "Answers JSON",
  },
} as const;

export const option = {
  projectType: "Wedding",
  projectStage: "Inquiry",
  paymentMethod: "Stripe",
  originLive: "Website form",
  originTest: "Test",
  stageArchived: "Archived",
  packageType: "Package",
  addonType: "Add-on",
  sentBy: "Site function",
  questionnaireSubmitted: "Submitted",
  leadSourceDefault: "Website form",
} as const;

/**
 * "How did you hear about me" → the Notion `Lead source` select options
 * (handoff 1.4). The form sends the key; anything unrecognised falls back to
 * the default, because an unknown option name would make Notion reject the row.
 */
export const LEAD_SOURCES = [
  "Instagram",
  "Google",
  "Referral",
  "Vendor",
  "The Knot",
  "WeddingWire",
  "Facebook",
  "Other",
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

/** Every valid `Lead source` option in Notion, for the verify script. */
export const ALL_LEAD_SOURCE_OPTIONS = [
  "Website form",
  "Referral",
  "Instagram",
  "Vendor",
  "Repeat client",
  "Email",
  "Other",
  "The Knot",
  "Google",
  "Facebook",
  "WeddingWire",
  "Thumbtack",
  "Wedding Spot",
] as const;

export type PackageKey = "rosie" | "binx" | "boujee";

/** Which package a Notion package name refers to. */
export function packageKey(packageName: string): PackageKey | null {
  const n = packageName.toLowerCase();
  if (n.includes("rosie")) return "rosie";
  if (n.includes("binx")) return "binx";
  if (n.includes("boujee")) return "boujee";
  return null;
}

/**
 * Which add-ons a couple can pick, given her package (Travelle, 2026-12-08).
 * The brochure page and /api/brochure both call this, so a hand-crafted request
 * can't buy something the page wouldn't offer.
 *
 * - Travel is never pickable. Its own Notion row calls it "a policy line, not a
 *   product" — it goes on the invoice, and the page carries a disclaimer.
 * - Full Ceremony: Rosie only. Binx and Boujee include it already.
 * - Raw Footage: Rosie and Binx. Boujee includes it already.
 * - Everything else is offered with every package, Engagement Film Session and
 *   the USB keepsake included.
 *
 * Matched on keywords rather than exact names, so a small rename in Notion
 * ("Full Ceremony (Rosie only)" → "Full Ceremony") doesn't change the rules.
 */
export function addonAvailable(packageName: string, addonName: string): boolean {
  const a = addonName.toLowerCase();
  const pkg = packageKey(packageName);
  if (/travel|per mile/.test(a)) return false;
  if (/ceremony/.test(a)) return pkg === "rosie";
  if (/raw footage/.test(a)) return pkg === "rosie" || pkg === "binx";
  return true;
}

/** True for add-ons that are never shown to a couple, whatever the package. */
export const isPolicyLine = (addonName: string) => /travel|per mile/i.test(addonName);

/**
 * The name a couple sees. Notion keeps a note like "(Rosie only)" in the name
 * for Travelle's own reference; on the brochure it's redundant, because the
 * add-on is only ever offered alongside Rosie.
 */
export const addonDisplayName = (name: string) =>
  name.replace(/\s*\((?:rosie[^)]*|[^)]*only)\)\s*$/i, "").trim();
