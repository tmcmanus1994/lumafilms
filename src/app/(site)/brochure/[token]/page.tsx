import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import PageMeta from "@/components/PageMeta";
import VimeoFacade from "@/components/VimeoFacade";
import { getProject, listPackages } from "@/lib/notion";
import { addonDisplayName, isPolicyLine, option } from "@/lib/notion-config";
import { verifyBrochureToken } from "@/lib/brochure-token";
import { formatProjectDate } from "@/lib/mail";
import { site } from "@/lib/site";
import BrochurePicker, { type Row } from "./BrochurePicker";
import { CONFIRMATION, REEL_LINE, REFERENCE_FILMS, TRAVEL_DISCLAIMER } from "./copy";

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

const lift =
  "transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 " +
  "hover:shadow-[0_18px_40px_-18px_rgba(28,25,23,0.35)] motion-reduce:transition-none motion-reduce:hover:translate-y-0";

export default async function BrochurePage({ params }: Props) {
  const { token } = await params;
  const projectId = verifyBrochureToken(token);
  if (!projectId) notFound();

  const project = await getProject(projectId);
  if (!project) notFound();

  const rows = await listPackages();
  const toRow = (r: (typeof rows)[number]): Row => ({ id: r.id, name: r.name, price: r.price });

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

  // Already picked, or already signed: show her selection rather than the
  // picker, so a second visit can't quietly overwrite a decision.
  const locked = project.proposalCompleted || project.contractSigned;
  const chosen = locked
    ? rows.filter((r) => project.packageIds.some((id) => id.replace(/-/g, "") === r.id.replace(/-/g, "")))
    : [];
  const chosenPackage = chosen.find((c) => c.type === option.packageType);
  const chosenAddons = chosen.filter((c) => c.type === option.addonType);

  return (
    <>
      <PageMeta page_type="brochure" />

      {/* Hero */}
      <section className="relative flex min-h-[62vh] items-end overflow-hidden bg-ink md:min-h-[70vh]">
        <Image
          src="/images/brochure/hero.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[center_30%] opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
        <div className="relative w-full px-5 pb-12 md:px-16 md:pb-16">
          <div className="mx-auto max-w-[1040px]">
            <p className="eyebrow mb-4 !text-sand">Wedding Film Packages</p>
            <h1 className="display mb-4 max-w-[760px] text-[38px] leading-[1.05] text-bone md:text-[64px]">
              Packages Named After the Pets Who Run My House
            </h1>
            <p className="romantic text-[20px] text-sand md:text-[26px]">
              {project.names}
              {project.eventDate ? ` · ${formatProjectDate(project.eventDate)}` : ""}
            </p>
          </div>
        </div>
      </section>

      <div className="px-5 md:px-16">
        <div className="mx-auto max-w-[1040px]">
          {/* Intro + the reel line */}
          <section className="py-12 md:py-16">
            <p className="max-w-[680px] text-[16px] leading-relaxed text-espresso md:text-[18px]">
              Every package includes 4K filming, licensed music, and lifetime access in your private
              Luma gallery.
            </p>
            <div className="mt-6 inline-flex items-center gap-3 border border-linen-dark bg-sand/40 px-5 py-3 transition-colors duration-300 hover:border-ink">
              <span aria-hidden className="text-[18px]">✦</span>
              <p className="text-[14px] leading-snug text-ink md:text-[15px]">{REEL_LINE}</p>
            </div>
          </section>

          {/* Reference films */}
          <section className="border-t hairline py-12 md:py-16">
            <p className="eyebrow mb-3">Watch Before You Pick</p>
            <h2 className="display mb-8 text-[30px] md:text-[40px]">See what you&rsquo;re choosing</h2>
            <div className="grid gap-8 md:grid-cols-2">
              {REFERENCE_FILMS.map((f) => (
                <figure key={f.vimeo} className={`group ${lift}`}>
                  <VimeoFacade vimeoUrl={f.vimeo} title={f.label} className="aspect-video w-full" />
                  <figcaption className="mt-4">
                    <span className="display block text-[22px]">{f.label}</span>
                    <span className="mt-1 block text-[14px] leading-relaxed text-espresso">{f.caption}</span>
                  </figcaption>
                </figure>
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
                schedulerUrl={site.schedulerUrl}
                confirmation={CONFIRMATION}
              />
            )}
          </section>
        </div>
      </div>

      {/* Closing */}
      <section className="group relative mt-4 overflow-hidden bg-ink">
        <div className="relative h-[46vh] min-h-[300px] md:h-[60vh]">
          <Image
            src="/images/brochure/closing.jpg"
            alt="A couple walking back up the aisle under flowering trees"
            fill
            sizes="100vw"
            className="object-cover opacity-85 transition-transform duration-[1500ms] ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/85 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 px-5 pb-10 md:px-16 md:pb-14">
            <div className="mx-auto max-w-[1040px]">
              <p className="romantic max-w-[620px] text-[22px] leading-snug text-bone md:text-[30px]">
                Reserve your date with a retainer — split the rest into payments, fully paid before
                your wedding.
              </p>
            </div>
          </div>
        </div>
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
