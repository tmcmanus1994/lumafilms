"use client";

import { useMemo, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { site } from "@/lib/site";
import {
  CLOSING,
  SECTIONS,
  coverageOptions,
  isRequired,
  questionVisible,
  sectionVisible,
  type Answers,
  type Ctx,
  type Question,
} from "@/lib/questionnaire-schema";

/**
 * The questionnaire form. Questions appear and disappear as the couple answers
 * (the DJ contact only after "Yes", and so on); /api/questionnaire applies the
 * same rules on the server, so what's saved always matches what was shown.
 *
 * Styling matches the inquiry form: underline-only fields and eyebrow labels.
 */

const field =
  "w-full border-0 border-b border-taupe bg-transparent px-0 py-2.5 text-base text-ink " +
  "placeholder:text-taupe-light focus:border-ink focus:outline-none focus:ring-0 transition-colors";

type Props = {
  link: string;
  ctx: Ctx;
  initialAnswers: Answers;
  submitted: boolean;
};

export default function QuestionnaireForm({ link, ctx, initialAnswers, submitted }: Props) {
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [wasSubmitted, setWasSubmitted] = useState(submitted);
  const formRef = useRef<HTMLFormElement>(null);

  const sections = useMemo(() => SECTIONS.filter((s) => sectionVisible(s, ctx)), [ctx]);

  function set(id: string, value: string | string[]) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    if (missing.has(id)) {
      setMissing((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  function findMissing(): string[] {
    return sections
      .flatMap((s) => s.questions.filter((q) => questionVisible(q, answers, ctx)))
      .filter((q) => isRequired(q, ctx))
      .filter((q) => {
        const v = answers[q.id];
        return Array.isArray(v) ? v.length === 0 : !String(v ?? "").trim();
      })
      .map((q) => q.id);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const gaps = findMissing();
    if (gaps.length) {
      setMissing(new Set(gaps));
      setStatus("error");
      setError(gaps.length === 1 ? "One required answer is missing." : `${gaps.length} required answers are missing.`);
      const el = formRef.current?.querySelector<HTMLElement>(`[data-q="${gaps[0]}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setStatus("saving");
    setError("");
    try {
      const res = await fetch("/api/questionnaire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ link, answers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      track("questionnaire_submit", { is_update: wasSubmitted });
      setWasSubmitted(true);
      setStatus("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setStatus("error");
      setError((err as Error).message.replace(/[.!?]?$/, "."));
    }
  }

  if (status === "done") {
    return (
      <section className="reveal-in border-t hairline py-14 text-center">
        <p className="eyebrow mb-3">All Set</p>
        <h2 className="display mb-5 text-[34px] md:text-[46px]">Thank you!</h2>
        <p className="romantic mx-auto max-w-[540px] text-[20px] leading-normal md:text-[23px]">
          I have everything I need to plan your day. I can&rsquo;t wait to film it.
        </p>
        <p className="mt-6 text-[14px] leading-relaxed text-taupe">
          Something change? Come back to this same link and update your answers anytime before your wedding.
        </p>
        <button type="button" onClick={() => setStatus("idle")} className="btn mt-9">
          Review My Answers
        </button>
      </section>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate>
      {wasSubmitted && (
        <p className="mb-2 border hairline bg-bone px-5 py-4 text-center text-[14px] leading-relaxed text-espresso">
          I already have your answers. Change anything below and press Save to update them.
        </p>
      )}

      {sections.map((s) => (
        <section key={s.title} className="border-t hairline py-10 md:py-12">
          <p className="eyebrow mb-2">{s.eyebrow}</p>
          <h2 className="display mb-8 text-[30px] leading-tight md:text-[38px]">{s.title}</h2>
          <div className="flex flex-col gap-8">
            {s.questions
              .filter((q) => questionVisible(q, answers, ctx))
              .map((q) => (
                <Field
                  key={q.id}
                  q={q}
                  ctx={ctx}
                  value={answers[q.id]}
                  required={isRequired(q, ctx)}
                  missing={missing.has(q.id)}
                  onChange={(v) => set(q.id, v)}
                />
              ))}
          </div>
        </section>
      ))}

      <section className="border-t hairline py-10 text-center md:py-12">
        <p className="eyebrow mb-4">Before You Submit</p>
        {CLOSING.map((line) => (
          <p key={line} className="romantic mx-auto mb-3 max-w-[560px] text-[19px] leading-normal md:text-[21px]">
            {line}
          </p>
        ))}
        <p className="romantic mb-9 text-[19px] md:text-[21px]">Warm regards, Travelle</p>

        <button type="submit" disabled={status === "saving"} className="btn btn-fill disabled:opacity-60">
          {status === "saving" ? "Saving…" : wasSubmitted ? "Save My Changes" : "Submit My Answers"}
        </button>

        {status === "error" && (
          <p role="alert" className="mx-auto mt-5 max-w-[520px] text-[14px] leading-relaxed text-espresso">
            {error}{" "}
            {missing.size === 0 && (
              <>
                If it keeps happening, email me at{" "}
                <a href={`mailto:${site.email}`} className="underline underline-offset-2">
                  {site.email}
                </a>
                .
              </>
            )}
          </p>
        )}
      </section>
    </form>
  );
}

function Field({
  q,
  ctx,
  value,
  required,
  missing,
  onChange,
}: {
  q: Question;
  ctx: Ctx;
  value: string | string[] | undefined;
  required: boolean;
  missing: boolean;
  onChange: (v: string | string[]) => void;
}) {
  const id = `q-${q.id}`;
  const str = typeof value === "string" ? value : "";

  const label = (
    <span className="mb-2 block text-[16px] font-medium leading-snug text-ink">
      {q.label}
      {!required && <span className="ml-1.5 text-[13px] font-normal text-taupe">(optional)</span>}
    </span>
  );
  const help = q.help ? <span className="mb-2 block text-[14px] leading-relaxed text-taupe">{q.help}</span> : null;
  const flag = missing ? (
    <span role="alert" className="mt-2 block text-[13px] text-espresso">
      Please answer this one.
    </span>
  ) : null;

  if (q.kind === "choice" || q.kind === "multi" || (q.kind === "coverage" && ctx.hours)) {
    const options = q.kind === "choice" || q.kind === "multi" ? q.options : coverageOptions(ctx.hours);
    const multi = q.kind === "multi";
    const selected = multi ? (Array.isArray(value) ? value : []) : [str];
    const stacked = options.some((o) => o.label.length > 28);
    return (
      <fieldset data-q={q.id}>
        <legend className="contents">{label}</legend>
        {q.kind === "coverage" && (
          <span className="mb-3 block text-[14px] leading-relaxed text-taupe">
            Your package includes {ctx.hours} hours. Pick a start time; the end time is shown with it.
          </span>
        )}
        {help}
        <div className={stacked ? "flex flex-col gap-2.5" : "flex flex-wrap gap-2.5"}>
          {options.map((o) => {
            const on = selected.includes(o.value);
            return (
              <label
                key={o.value}
                className={`cursor-pointer border px-4 py-2.5 text-[15px] leading-snug transition-colors duration-200 motion-reduce:transition-none ${
                  on ? "border-ink bg-ink text-bone" : "border-linen-dark bg-bone text-ink hover:border-ink"
                } ${missing ? "border-espresso" : ""}`}
              >
                <input
                  type={multi ? "checkbox" : "radio"}
                  name={q.id}
                  value={o.value}
                  checked={on}
                  onChange={(e) => {
                    if (multi) {
                      const checked = e.currentTarget.checked;
                      const prev = Array.isArray(value) ? value : [];
                      onChange(checked ? [...prev, o.value] : prev.filter((x) => x !== o.value));
                    } else {
                      onChange(o.value);
                    }
                  }}
                  className="sr-only"
                />
                {o.label}
              </label>
            );
          })}
        </div>
        {flag}
      </fieldset>
    );
  }

  const common = {
    id,
    name: q.id,
    value: str,
    placeholder: q.placeholder,
    "aria-invalid": missing || undefined,
    className: `${field} ${missing ? "border-espresso" : ""}`,
  };

  return (
    <div data-q={q.id}>
      <label htmlFor={id} className="block">
        {label}
        {q.kind === "coverage" ? (
          <span className="mb-2 block text-[14px] leading-relaxed text-taupe">Your start and end times.</span>
        ) : (
          help
        )}
      </label>
      {q.kind === "long" ? (
        <textarea {...common} rows={3} className={`${common.className} resize-y`} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          {...common}
          type={q.kind === "phone" ? "tel" : q.kind === "time" ? "time" : "text"}
          autoComplete={q.kind === "phone" ? "tel" : "off"}
          placeholder={q.kind === "coverage" ? "1:00 PM to 9:00 PM" : q.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {flag}
    </div>
  );
}
