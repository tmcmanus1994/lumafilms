import { NextResponse } from "next/server";
import { logActivity, updateQuestionnaireRow } from "@/lib/notion";
import { option } from "@/lib/notion-config";
import { buildProperties, loadQuestionnaire } from "@/lib/questionnaire";
import { notifyEmail, questionnaireNotice, sendMail } from "@/lib/mail";

/*
 * Saves the wedding day questionnaire to the couple's Questionnaires row.
 *
 * Validated against what this couple's package shows (src/lib/questionnaire.ts),
 * never against what the browser claims. A couple can update their answers any
 * time until the wedding date; each save marks the row for a fresh brief.
 */
export const runtime = "nodejs";

type Body = { link?: string; answers?: unknown };

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const loaded = await loadQuestionnaire(body.link ?? "");
  if (!loaded) return NextResponse.json({ error: "This link isn't valid" }, { status: 404 });
  if (loaded.closed) {
    return NextResponse.json(
      { error: "Your wedding date has passed, so this questionnaire is closed. Reply to my email with anything you need" },
      { status: 409 }
    );
  }

  const built = buildProperties(body.answers, loaded.ctx);
  if (!built.ok) {
    return NextResponse.json({ error: "A few required answers are missing", missing: built.missing }, { status: 400 });
  }

  await updateQuestionnaireRow(loaded.row.id, built.properties);

  const isUpdate = loaded.row.status === option.questionnaireSubmitted;
  await logActivity(isUpdate ? "Questionnaire updated" : "Questionnaire submitted", loaded.project.id);

  try {
    await sendMail({
      to: notifyEmail(),
      ...questionnaireNotice({
        names: loaded.project.names,
        eventDate: loaded.project.eventDate,
        answers: built.clean,
        ctx: loaded.ctx,
        isUpdate,
        notionUrl: loaded.project.url,
      }),
    });
  } catch (err) {
    // The answers are already saved in Notion; a failed notice must not lose them.
    console.error("[questionnaire] notice failed:", (err as Error).message);
  }

  return NextResponse.json({ ok: true, isUpdate });
}
