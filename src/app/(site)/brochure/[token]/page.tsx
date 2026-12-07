import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageMeta from "@/components/PageMeta";
import { getProject, listPackages } from "@/lib/notion";
import { INCLUDED_ADDONS, option, packageKey } from "@/lib/notion-config";
import { verifyBrochureToken } from "@/lib/brochure-token";
import { formatProjectDate } from "@/lib/mail";
import { site } from "@/lib/site";
import BrochurePicker, { type Row } from "./BrochurePicker";

/*
 * Her personal brochure (handoff 1.7).
 *
 * Noindex, excluded from the sitemap, and disallowed in robots.txt — the link
 * is private to one couple. Prices come from Notion, not from this file, so a
 * price change in Notion shows up without a deploy.
 *
 * Copy is Appendix A of docs/client-system-handoff.md, word for word.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your Wedding Film Packages",
  robots: { index: false, follow: false },
};

/** Draft wording, pending Travelle's approval (handoff 1.7 / 2.5). */
const CONFIRMATION =
  "Got it. I'll review your pick and send your contract, usually the same day. Nothing is charged today.";

type Props = { params: Promise<{ token: string }> };

export default async function BrochurePage({ params }: Props) {
  const { token } = await params;
  const projectId = verifyBrochureToken(token);
  if (!projectId) notFound();

  const project = await getProject(projectId);
  if (!project) notFound();

  const rows = await listPackages();
  const toRow = (r: (typeof rows)[number]): Row => ({
    id: r.id,
    name: r.name,
    price: r.price,
    included: r.included,
  });

  const packages = rows
    .filter((r) => r.type === option.packageType)
    .sort((a, b) => a.price - b.price)
    .map(toRow);
  const addons = rows
    .filter((r) => r.type === option.addonType)
    .sort((a, b) => a.price - b.price)
    .map(toRow);

  // Resolved server-side so the picker needs no knowledge of package naming.
  const includedByPackageId: Record<string, string[]> = {};
  for (const p of packages) {
    const key = packageKey(p.name);
    includedByPackageId[p.id] = key ? INCLUDED_ADDONS[key] : [];
  }

  // Already picked, or already signed: show her selection rather than the
  // picker, so a second visit can't quietly overwrite a decision.
  const locked = project.proposalCompleted || project.contractSigned;
  const chosen = locked ? rows.filter((r) => project.packageIds.some((id) => id.replace(/-/g, "") === r.id.replace(/-/g, ""))) : [];

  return (
    <>
      <PageMeta page_type="brochure" />

      <section className="px-5 py-14 md:px-16 md:py-20">
        <div className="mx-auto max-w-[720px]">
          <p className="eyebrow mb-4">Wedding Film Packages</p>
          <h1 className="display mb-4 text-[34px] leading-tight md:text-[52px]">
            Packages Named After the Pets Who Run My House
          </h1>
          <p className="romantic mb-8 text-[20px] leading-normal md:text-[24px]">
            {project.names}
            {project.eventDate ? ` · ${formatProjectDate(project.eventDate)}` : ""}
          </p>
          <p className="mb-10 text-[15px] leading-relaxed text-espresso md:text-base">
            Every package includes 4K filming, licensed music, your Instagram reel within 48 hours,
            and lifetime access in your private Luma gallery.
          </p>

          {locked ? (
            <div className="border-t hairline pt-8">
              <p className="eyebrow mb-3">Your Selection</p>
              {chosen.length > 0 ? (
                <>
                  <h2 className="display mb-4 text-[30px] md:text-[40px]">
                    {chosen.find((c) => c.type === option.packageType)?.name ?? "Your package"}
                  </h2>
                  {chosen.filter((c) => c.type === option.addonType).length > 0 && (
                    <p className="mb-2 text-[15px] leading-relaxed text-espresso">
                      Plus{" "}
                      {chosen
                        .filter((c) => c.type === option.addonType)
                        .map((c) => c.name)
                        .join(", ")}
                    </p>
                  )}
                </>
              ) : (
                <h2 className="display mb-4 text-[30px] md:text-[40px]">Your package is confirmed</h2>
              )}
              {project.total != null && (
                <p className="display mb-6 text-[24px]">${project.total.toLocaleString()}</p>
              )}
              <p className="romantic text-[19px] leading-normal md:text-[22px]">
                {project.contractSigned
                  ? "Your contract is signed — everything is set. Reply to my email anytime."
                  : CONFIRMATION}
              </p>
              <p className="mt-6 text-[14px] leading-relaxed text-taupe">
                Want to change something? Just reply to my email and I&rsquo;ll sort it.
              </p>
            </div>
          ) : (
            <BrochurePicker
              token={token}
              packages={packages}
              addons={addons}
              includedByPackageId={includedByPackageId}
              schedulerUrl={site.schedulerUrl}
              confirmation={CONFIRMATION}
            />
          )}

          <div className="mt-12 border-t hairline pt-8 text-[14px] leading-relaxed text-taupe">
            <p className="mb-2">Venues beyond 50 miles of Little Rock add $1 per mile.</p>
            <p className="mb-2">
              Reserve your date with a retainer — split the rest into payments, fully paid before your
              wedding.
            </p>
            {/* Flagged in handoff 1.11: the contract now says typically 6–10 weeks,
                no later than 16. Suggested rewording awaiting Travelle's approval. */}
            <p>Your sneak peek within 48 hours. Your full film by a guaranteed date, in writing.</p>
          </div>
        </div>
      </section>
    </>
  );
}
