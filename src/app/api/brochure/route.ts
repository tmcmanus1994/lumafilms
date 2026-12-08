import { NextResponse } from "next/server";
import { getProject, listPackages, logActivity, saveProjectPick } from "@/lib/notion";
import { addonAvailable, addonDisplayName, option } from "@/lib/notion-config";
import { verifyBrochureToken } from "@/lib/brochure-token";
import { notifyEmail, pickNotice, sendMail } from "@/lib/mail";

/*
 * The brochure pick (handoff 1.8).
 *
 * The client's total is never trusted: the server reloads the chosen rows from
 * Notion and re-adds the prices itself. Deliberately never touches `Luma stage`
 * — stage changes belong to the automation outside this repo.
 */
export const runtime = "nodejs";

type Body = { token?: string; packageId?: string; addonIds?: string[] };

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const projectId = verifyBrochureToken(body.token ?? "");
  if (!projectId) return NextResponse.json({ error: "Invalid link" }, { status: 404 });

  const project = await getProject(projectId);
  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (project.contractSigned) {
    return NextResponse.json(
      { error: "Your contract is already signed — reply to my email and I'll sort any change." },
      { status: 409 }
    );
  }
  if (!body.packageId) {
    return NextResponse.json({ error: "Choose one package" }, { status: 400 });
  }

  // Reload from Notion and validate every chosen row, so a tampered request
  // cannot buy an add-on as a package or price something at zero.
  const rows = await listPackages();
  const byId = new Map(rows.map((r) => [r.id.replace(/-/g, ""), r]));

  const pkg = byId.get(body.packageId.replace(/-/g, ""));
  if (!pkg || pkg.type !== option.packageType) {
    return NextResponse.json({ error: "That package is not available" }, { status: 400 });
  }

  const addonIds = Array.from(new Set(body.addonIds ?? []));
  const addons = [];
  for (const id of addonIds) {
    const row = byId.get(id.replace(/-/g, ""));
    // Same rule the page uses to decide what to show — travel is never
    // pickable, and some add-ons only go with some packages.
    if (!row || row.type !== option.addonType || !addonAvailable(pkg.name, row.name)) {
      return NextResponse.json({ error: "One of those add-ons is not available" }, { status: 400 });
    }
    addons.push(row);
  }

  const total = pkg.price + addons.reduce((sum, a) => sum + a.price, 0);
  const addonNames = addons.map((a) => addonDisplayName(a.name));

  // A couple can change their pick until the contract is signed. A change is
  // flagged as one in the log and the notice, with what it replaced, so a
  // contract already drafted from the old pick gets caught.
  const bare = (id: string) => id.replace(/-/g, "");
  const newIds = [pkg.id, ...addons.map((a) => a.id)].map(bare).sort();
  const oldIds = project.packageIds.map(bare).sort();
  const isChange = project.proposalCompleted && oldIds.length > 0;
  if (isChange && newIds.join() === oldIds.join()) {
    // Saved the same thing again: nothing to write, nothing to tell Travelle.
    return NextResponse.json({ ok: true, packageName: pkg.name, addonNames, total });
  }
  const previous = isChange
    ? oldIds
        .map((id) => byId.get(id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .sort((a, b) => (a.type === option.packageType ? -1 : b.type === option.packageType ? 1 : 0))
        .map((r) => addonDisplayName(r.name))
        .join(" + ")
    : "";

  await saveProjectPick({
    projectId,
    packageAndAddonIds: [pkg.id, ...addons.map((a) => a.id)],
    total,
  });

  const summary = `${pkg.name}${addonNames.length ? ` + ${addonNames.join(", ")}` : ""}, total $${total.toLocaleString()}`;
  await logActivity(
    isChange ? `Package changed: ${summary} (was ${previous || "unknown"})` : `Package picked: ${summary}`,
    projectId
  );

  try {
    await sendMail({
      to: notifyEmail(),
      ...pickNotice({
        names: project.names,
        eventDate: project.eventDate,
        packageName: pkg.name,
        addonNames,
        total,
        notionUrl: project.url,
        previous: isChange ? previous || "unknown" : undefined,
      }),
    });
  } catch (err) {
    // The pick is already saved in Notion; a failed notice must not lose it.
    console.error("[brochure] pick notice failed:", (err as Error).message);
  }

  return NextResponse.json({
    ok: true,
    packageName: pkg.name,
    addonNames,
    total,
  });
}
