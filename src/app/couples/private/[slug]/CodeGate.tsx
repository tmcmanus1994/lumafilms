"use client";

import { useActionState } from "react";
import { openGallery } from "./actions";

export default function CodeGate({
  slug,
  couple,
  email,
}: {
  slug: string;
  couple: string;
  email: string;
}) {
  const [state, action, pending] = useActionState(openGallery, { wrong: false });

  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-24 text-center">
      <p className="eyebrow mb-4">Private Gallery</p>
      <h1 className="display mb-4 text-4xl md:text-5xl">{couple}</h1>
      <p className="mb-9 max-w-[420px] text-base leading-relaxed text-espresso">
        Your films are waiting. Enter the code I sent you to open them.
      </p>
      <form action={action} className="flex w-full max-w-[360px] flex-col gap-5">
        <input type="hidden" name="slug" value={slug} />
        <label htmlFor="gallery-code" className="eyebrow text-xs">
          Your code
        </label>
        <input
          id="gallery-code"
          name="code"
          type="text"
          required
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={state.wrong}
          aria-describedby={state.wrong ? "gallery-code-help" : undefined}
          className="rounded-none border-0 border-b border-[#C9BDA8] bg-transparent px-0 py-2.5 text-center font-body text-lg text-ink outline-none focus:border-ink"
        />
        <button type="submit" disabled={pending} className="btn btn-fill cursor-pointer disabled:opacity-60">
          {pending ? "Opening" : "Open Gallery"}
        </button>
        <div aria-live="polite">
          {state.wrong && !pending && (
            <p id="gallery-code-help" className="text-[15px] leading-relaxed text-espresso">
              That code didn&rsquo;t match. Give it another try, and if it still won&rsquo;t open,
              email me at{" "}
              <a href={`mailto:${email}`} className="break-words underline underline-offset-4">
                {email}
              </a>{" "}
              and I&rsquo;ll help you get in.
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
