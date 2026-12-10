#!/usr/bin/env node
/*
 * Checks src/lib/notion-config.ts against the live Notion workspace.
 *
 *   NOTION_TOKEN=secret_... node scripts/verify-notion.mjs
 *
 * Why this exists: every property and option name in notion-config.ts came from
 * Appendix B of the handoff, and a wrong name makes Notion reject the write at
 * runtime — on a real lead. This confirms each one before that can happen, and
 * is the fastest way to find what drifted if a write starts failing later.
 *
 * Read-only. It creates nothing and changes nothing.
 */
import { readFileSync } from "node:fs";

const token = process.env.NOTION_TOKEN;
if (!token) {
  console.error("Set NOTION_TOKEN first (the 'Luma site' integration secret).");
  process.exit(1);
}

// Read the config without a TS build step: pull the literals straight out.
const src = readFileSync(new URL("../src/lib/notion-config.ts", import.meta.url), "utf8");
const NOTION_VERSION = src.match(/NOTION_VERSION = "([^"]+)"/)?.[1];
const dataSources = Object.fromEntries(
  [...src.matchAll(/(\w+): \{\s*database: "[^"]+",\s*dataSource: "([^"]+)"/g)].map((m) => [m[1], m[2]])
);
const section = (name) => {
  const block = src.match(new RegExp(`${name}: \\{([^}]*)\\}`, "s"))?.[1] ?? "";
  return [...block.matchAll(/\w+: "([^"]+)"/g)].map((m) => m[1]);
};

const expected = {
  clients: section("client"),
  projects: section("project"),
  packages: section("pkg"),
  activity: section("activity"),
  templates: section("template"),
  questionnaires: [
    ...section("questionnaire"),
    // Answer fields, named next to each question in questionnaire-schema.ts.
    ...[...readFileSync(new URL("../src/lib/questionnaire-schema.ts", import.meta.url), "utf8").matchAll(/prop: "([^"]+)"/g)].map((m) => m[1]),
  ],
};

async function dataSource(id) {
  const res = await fetch(`https://api.notion.com/v1/data_sources/${id}`, {
    headers: { Authorization: `Bearer ${token}`, "Notion-Version": NOTION_VERSION },
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

let problems = 0;
console.log(`Notion-Version ${NOTION_VERSION}\n`);

for (const [name, id] of Object.entries(dataSources)) {
  process.stdout.write(`${name.padEnd(10)} `);
  let ds;
  try {
    ds = await dataSource(id);
  } catch (err) {
    console.log(`❌ unreachable — ${err.message}`);
    console.log(`           is the "Luma site" integration added to the Client System page?`);
    problems++;
    continue;
  }

  const actual = Object.keys(ds.properties ?? {});
  const want = expected[name] ?? [];
  const missing = want.filter((p) => !actual.includes(p));
  if (missing.length) {
    console.log(`❌ missing ${missing.length}: ${missing.join(", ")}`);
    console.log(`           has: ${actual.join(", ")}`);
    problems++;
  } else {
    console.log(`✅ ${want.length} properties present`);
  }

  // Select/status option names matter as much as property names.
  for (const [prop, def] of Object.entries(ds.properties ?? {})) {
    const opts = def.select?.options ?? def.status?.options;
    if (!opts) continue;
    const names = opts.map((o) => o.name);
    const needed = {
      Brand: ["Luma Films"],
      Type: name === "projects" ? ["Wedding"] : ["Package", "Add-on"],
      "Luma stage": ["Inquiry", "Archived"],
      Origin: ["Website form", "Test"],
      "Payment method": ["Stripe"],
      "Sent by": ["Site function"],
      "Lead source": ["Website form"],
    }[prop];
    if (!needed) continue;
    const gone = needed.filter((n) => !names.includes(n));
    if (gone.length) {
      console.log(`           ⚠ ${prop}: missing option(s) ${gone.join(", ")} — has: ${names.join(", ")}`);
      problems++;
    }
  }
}

// The brochure email template row.
const tplId = src.match(/BROCHURE_TEMPLATE_PAGE_ID = "([^"]+)"/)?.[1];
process.stdout.write(`\ntemplate   `);
const tpl = await fetch(`https://api.notion.com/v1/pages/${tplId}`, {
  headers: { Authorization: `Bearer ${token}`, "Notion-Version": NOTION_VERSION },
});
if (!tpl.ok) {
  console.log(`❌ ${tpl.status} — brochure email row not readable`);
  problems++;
} else {
  const page = await tpl.json();
  const active = page.properties?.Active?.checkbox;
  console.log(`✅ readable · Active = ${active === true ? "yes" : "NO (production sends the plain reply)"}`);
}

console.log(
  problems === 0
    ? "\n✅ notion-config.ts matches the workspace."
    : `\n❌ ${problems} problem(s). Fix the names in src/lib/notion-config.ts to match the workspace, or fix the workspace.`
);
process.exit(problems === 0 ? 0 : 1);
