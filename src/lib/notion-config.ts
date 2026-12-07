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

/**
 * Add-ons a package already includes, so the brochure doesn't offer them twice
 * (handoff Appendix B). Matched case-insensitively against the add-on's Notion
 * name; an add-on that matches nothing stays selectable on purpose, so a rename
 * in Notion can never silently hide something a couple could have bought.
 *
 * Full Ceremony is offered only with Rosie — Binx and Boujee both include it.
 */
export const INCLUDED_ADDONS: Record<string, string[]> = {
  rosie: [],
  binx: ["full ceremony"],
  boujee: [
    "full ceremony",
    "second shooter",
    "additional shooter",
    "every speech & moment",
    "every speech and moment",
    "engagement film session",
    "engagement video session",
    "raw footage",
  ],
};

/** Which INCLUDED_ADDONS bucket a package name falls into. */
export function packageKey(packageName: string): keyof typeof INCLUDED_ADDONS | null {
  const n = packageName.toLowerCase();
  if (n.includes("rosie")) return "rosie";
  if (n.includes("binx")) return "binx";
  if (n.includes("boujee")) return "boujee";
  return null;
}
