import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageMeta from "@/components/PageMeta";
import VimeoFacade from "@/components/VimeoFacade";
import { getProject, listPackages } from "@/lib/notion";
import { addonDisplayName, isPolicyLine, option } from "@/lib/notion-config";
import { verifyBrochureToken } from "@/lib/brochure-token";
import { formatProjectDate } from "@/lib/mail";
import { site } from "@/lib/site";
import BrochurePicker, { type Row } from "./BrochurePicker";
import { CONFIRMATION, REFERENCE_FILMS, TRAVEL_DISCLAIMER } from "./copy";
import IncludedIcons from "./IncludedIcons";

/*
 * Her personal brochure (handoff 1.7).
 *
 * Noindex, excluded from the sitemap, and disallowed in robots.txt — the link
 * is private to one couple. Prices come from Notion, not from this file, so a
 * price change in Notion shows up without a deploy. Feature copy is Appendix A
 * of docs/client-system-handoff.md, word for word (see ./copy.ts).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your Wedding Film Packages",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ token: string }> };


export default async function BrochurePage({ params }: Props) {
  const { token } = await params;
  const projectId = verifyBrochureToken(token);
  if (!projectId) notFound();

  const project = await getProject(projectId);
  if (!project) notFound();

  const rows = await listPackages();
  const toRow = (r: (typeof rows)[number]): Row => ({ id: r.id, name: r.name, price: r.price, included: r.included });

  const packages = rows
    .filter((r) => r.type === option.packageType)
    .sort((a, b) => a.price - b.price)
    .map(toRow);
  // Travel never reaches the picker: it is a policy line on the invoice, not
  // something a couple chooses. The disclaimer at the bottom covers it.
  const addons = rows
    .filter((r) => r.type === option.addonType && !isPolicyLine(r.name))
    .sort((a, b) => a.price - b.price)
    .map(toRow);

  // Once the contract is signed the selection is locked — changes go through
  // Travelle. Before that, a couple who already picked sees their selection
  // with a "Change my selection" button (Travelle, 2026-12-08).
  const locked = project.contractSigned;
  const hasPick = project.proposalCompleted || project.contractSigned;
  const chosen = hasPick
    ? rows.filter((r) => project.packageIds.some((id) => id.replace(/-/g, "") === r.id.replace(/-/g, "")))
    : [];
  const chosenPackage = chosen.find((c) => c.type === option.packageType);
  const chosenAddons = chosen.filter((c) => c.type === option.addonType && !isPolicyLine(c.name));
  const initialPick =
    !locked && chosenPackage
      ? {
          packageId: chosenPackage.id,
          addonIds: chosenAddons.map((a) => a.id),
          packageName: chosenPackage.name,
          addonNames: chosenAddons.map((a) => addonDisplayName(a.name)),
          total: project.total ?? chosen.reduce((sum, c) => sum + c.price, 0),
        }
      : undefined;

  const dateLine = project.eventDate ? formatProjectDate(project.eventDate) : "";
  // The form saves "Still deciding" when no venue was given — not worth a headline.
  const venue = /still deciding/i.test(project.location) ? "" : project.location.trim();

  const landscapeFilms = REFERENCE_FILMS.filter((f) => !f.vertical);
  const verticalFilms = REFERENCE_FILMS.filter((f) => f.vertical);

  return (
    <>
      <PageMeta page_type="brochure" />

      <div className="px-5 md:px-16">
        <div className="mx-auto max-w-[1040px]">
          {/* Header — her names, date and venue, big */}
          <header className="pb-12 pt-14 text-center md:pb-16 md:pt-24">
            <p className="eyebrow mb-5">Your Wedding Film Packages</p>
            <h1 className="display text-[48px] leading-[1.02] md:text-[92px]">{project.names}</h1>
            {(dateLine || venue) && (
              <p className="romantic mt-5 text-[20px] text-espresso md:text-[28px]">
                {[dateLine, venue].filter(Boolean).join(" · ")}
              </p>
            )}
          </header>

          {/* Included in every package */}
          <section className="border-t hairline py-12 md:py-14">
            <p className="eyebrow mb-2 text-center">Every Package Includes</p>
            <p className="mb-9 text-center text-[14px] text-taupe md:mb-11">
              All filmed in 4K, with licensed music and the real sound of your day.
            </p>
            <IncludedIcons />
          </section>

          {/* Reference films */}
          <section className="border-t hairline py-12 md:py-16">
            <p className="eyebrow mb-3">Watch Before You Pick</p>
            <h2 className="display mb-8 text-[30px] md:text-[40px]">See what you&rsquo;re choosing</h2>
            {/* Widescreen films stacked on the left, the vertical teaser beside
                them at roughly the same height. With no vertical film, a plain
                grid. No hover shadow on films (Travelle, 2026-12-08). */}
            <div
              className={`grid gap-8 md:items-start ${
                verticalFilms.length ? "md:grid-cols-[1fr_0.73fr]" : "md:grid-cols-3"
              }`}
            >
              <div className={verticalFilms.length ? "flex flex-col gap-8" : "contents"}>
                {landscapeFilms.map((f) => (
                  <Film key={f.vimeo} {...f} />
                ))}
              </div>
              {verticalFilms.map((f) => (
                <Film key={f.vimeo} {...f} />
              ))}
            </div>
          </section>

          {/* Picker, or her saved selection */}
          <section className="border-t hairline py-12 md:py-16">
            {locked ? (
              <div className="text-center">
                <p className="eyebrow mb-3">Your Selection</p>
                <h2 className="display mb-3 text-[34px] md:text-[46px]">
                  {chosenPackage?.name ?? "Your package is confirmed"}
                </h2>
                {chosenAddons.length > 0 && (
                  <p className="mb-2 text-[15px] leading-relaxed text-espresso">
                    Plus {chosenAddons.map((c) => addonDisplayName(c.name)).join(", ")}
                  </p>
                )}
                {project.total != null && (
                  <p className="display mb-8 text-[28px]">${project.total.toLocaleString()}</p>
                )}
                <p className="romantic mx-auto max-w-[520px] text-[20px] leading-normal md:text-[23px]">
                  Your contract is signed — everything is set. Reply to my email anytime.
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
                schedulerUrl={site.schedulerUrl}
                confirmation={CONFIRMATION}
                initialPick={initialPick}
              />
            )}
          </section>
        </div>
      </div>

      {/* Closing */}
      <section className="border-t hairline px-5 py-12 text-center md:px-16 md:py-16">
        <p className="romantic mx-auto max-w-[620px] text-[22px] leading-snug md:text-[28px]">
          Reserve your date with a retainer — split the rest into payments, fully paid before your
          wedding.
        </p>
      </section>

      {/* Fine print */}
      <section className="px-5 py-10 md:px-16">
        <div className="mx-auto max-w-[1040px] text-[14px] leading-relaxed text-taupe">
          <p className="mb-2">{TRAVEL_DISCLAIMER}</p>
          {/* Flagged in handoff 1.11: the contract now says typically 6–10 weeks,
              no later than 16. Suggested rewording awaiting Travelle's approval. */}
          <p>Your sneak peek within 48 hours. Your full film by a guaranteed date, in writing.</p>
        </div>
      </section>
    </>
  );
}

/** One reference film. Vertical films get a 9:16 frame, narrower on phones so
 *  the reel doesn't fill a whole screen. */
function Film({ label, caption, vimeo, vertical, poster }: (typeof REFERENCE_FILMS)[number]) {
  return (
    <figure className={vertical ? "mx-auto w-full max-w-[300px] md:max-w-none" : ""}>
      <VimeoFacade
        vimeoUrl={vimeo}
        title={label}
        poster={poster}
        className={`w-full ${vertical ? "aspect-[9/16]" : "aspect-video"}`}
      />
      <figcaption className="mt-4">
        <span className="display block text-[22px]">{label}</span>
        <span className="mt-1 block text-[14px] leading-relaxed text-espresso">{caption}</span>
      </figcaption>
    </figure>
  );
}
