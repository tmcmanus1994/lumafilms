import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageMeta from "@/components/PageMeta";
import { formatProjectDate } from "@/lib/mail";
import { loadQuestionnaire } from "@/lib/questionnaire";
import { option } from "@/lib/notion-config";
import { site } from "@/lib/site";
import QuestionnaireForm from "./QuestionnaireForm";

/*
 * The couple's wedding day questionnaire (Travelle, 2026-12-09).
 *
 * Built like the brochure: a private link per couple, noindex, disallowed in
 * robots.txt. Claude emails the link 30 days before the wedding; the answers
 * save to the couple's row in the Notion Questionnaires database, and Claude
 * writes Travelle's wedding day brief from them.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your Wedding Day Questionnaire",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ link: string }> };

export default async function QuestionnairePage({ params }: Props) {
  const { link } = await params;
  const loaded = await loadQuestionnaire(link);
  if (!loaded) notFound();

  const { project, ctx, answers, closed, packageName } = loaded;
  const submitted = loaded.row.status === option.questionnaireSubmitted;
  const dateLine = project.eventDate ? formatProjectDate(project.eventDate) : "";
  const venue = /still deciding/i.test(project.location) ? "" : project.location.trim();

  return (
    <>
      <PageMeta page_type="questionnaire" />

      <div className="px-5 md:px-16">
        <div className="mx-auto max-w-[760px]">
          <header className="pb-10 pt-14 text-center md:pb-14 md:pt-24">
            <p className="eyebrow mb-5">Your Wedding Day Questionnaire</p>
            <h1 className="display text-[44px] leading-[1.02] md:text-[80px]">{project.names}</h1>
            {(dateLine || venue) && (
              <p className="romantic mt-5 text-[20px] text-espresso md:text-[26px]">
                {[dateLine, venue].filter(Boolean).join(" · ")}
              </p>
            )}
          </header>

          {closed ? (
            <section className="border-t hairline py-12 text-center">
              <p className="romantic mx-auto max-w-[520px] text-[21px] leading-normal md:text-[24px]">
                Your wedding day has come and gone, so this questionnaire is closed. Thank you again for
                letting me be part of it.
              </p>
              <p className="mt-6 text-[14px] text-taupe">
                Need anything? Email me at{" "}
                <a href={`mailto:${site.email}`} className="underline underline-offset-2">
                  {site.email}
                </a>
                .
              </p>
            </section>
          ) : (
            <>
              <section className="border-t hairline py-10 md:py-12">
                <p className="romantic mx-auto max-w-[600px] text-center text-[20px] leading-normal md:text-[23px]">
                  This helps me plan your day: your timeline, your people, and the moments that matter
                  most. It takes about ten minutes, and you can come back and change anything until your
                  wedding.
                </p>
                {packageName && (
                  <p className="mt-5 text-center text-[14px] text-taupe">
                    Your package: {packageName}
                    {ctx.hours ? `, ${ctx.hours} hours of coverage` : ""}
                  </p>
                )}
              </section>

              <QuestionnaireForm link={link} ctx={ctx} initialAnswers={answers} submitted={submitted} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
