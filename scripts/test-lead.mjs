#!/usr/bin/env node
/*
 * Posts one fake lead at a deployment and prints the response (handoff 1.12).
 *
 *   node scripts/test-lead.mjs https://lumafilms-git-client-system-....vercel.app
 *   node scripts/test-lead.mjs http://localhost:3000 --date 2028-09-16
 *
 * Preview deployments sit behind Vercel Authentication, so pass a protection
 * bypass token when the response comes back as HTML instead of JSON:
 *   --bypass <VERCEL_AUTOMATION_BYPASS_SECRET>
 *
 * Everything this creates lands in Notion with Origin = Test and a TEST title,
 * as long as the target is not production.
 */
const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith("http")) ?? "http://localhost:3000").replace(/\/$/, "");
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

// Far-off date by default so a test never collides with a real booking.
const date = flag("date", "2028-09-16");
const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, "");
const bypass = flag("bypass", process.env.VERCEL_AUTOMATION_BYPASS_SECRET);

const lead = {
  date,
  names: `Test Couple ${stamp}`,
  email: `test+${stamp}@example.com`,
  phone: "(501) 555-0134",
  venue: "Legacy Acres",
  leadSource: "Google",
  message: `Automated test lead from scripts/test-lead.mjs at ${new Date().toISOString()}`,
  // Past the 3-second minimum, or the route drops it as a bot.
  elapsedMs: 9000,
};

const url = new URL(`${base}/api/contact`);
if (bypass) {
  url.searchParams.set("x-vercel-protection-bypass", bypass);
  url.searchParams.set("x-vercel-set-bypass-cookie", "true");
}

console.log(`POST ${url.origin}${url.pathname}`);
console.log(JSON.stringify(lead, null, 2));

const res = await fetch(url, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    ...(bypass ? { "x-vercel-protection-bypass": bypass } : {}),
  },
  body: JSON.stringify(lead),
});

const body = await res.text();
console.log(`\n← ${res.status} ${res.statusText}`);
try {
  console.log(JSON.stringify(JSON.parse(body), null, 2));
} catch {
  console.log(body.slice(0, 500));
  if (body.includes("<html")) {
    console.log("\nThat is an HTML page, not the API — the preview is behind Vercel Authentication.");
    console.log("Re-run with --bypass <VERCEL_AUTOMATION_BYPASS_SECRET>.");
  }
}
process.exit(res.ok ? 0 : 1);
