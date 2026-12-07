"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { LEAD_SOURCES } from "@/lib/notion-config";
import { site } from "@/lib/site";

/**
 * The site's own inquiry form (handoff 1.4). Replaces the embedded HoneyBook
 * widget: the lead now goes to /api/contact, which writes it into Notion and
 * emails the couple her brochure link within seconds.
 *
 * Styling follows design-reference/Luma Contact.dc.html — underline-only
 * fields, eyebrow labels — using the site's own tokens rather than hex codes.
 */

const field =
  "w-full border-0 border-b border-taupe bg-transparent px-0 py-2.5 text-base text-ink " +
  "placeholder:text-taupe-light focus:border-ink focus:outline-none focus:ring-0 transition-colors";

function Label({ htmlFor, children, optional }: { htmlFor: string; children: string; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="eyebrow mb-1.5 block text-[12px]">
      {children}
      {optional && <span className="ml-1.5 normal-case tracking-normal text-taupe">(optional)</span>}
    </label>
  );
}

export default function InquiryForm() {
  const mountedAt = useRef<number>(Date.now());
  const started = useRef(false);
  const dateTracked = useRef(false);
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    mountedAt.current = Date.now();
  }, []);

  function onFirstInteraction() {
    if (started.current) return;
    started.current = true;
    track("form_start");
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setError("");

    const form = new FormData(e.currentTarget);
    const payload = {
      date: String(form.get("date") ?? ""),
      names: String(form.get("names") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      venue: String(form.get("venue") ?? ""),
      leadSource: String(form.get("leadSource") ?? ""),
      message: String(form.get("message") ?? ""),
      company: String(form.get("company") ?? ""), // honeypot
      elapsedMs: Date.now() - mountedAt.current,
    };

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Something went wrong");

      track("form_submit", {
        has_venue: Boolean(payload.venue.trim()),
        lead_source_page: window.__lumaPage?.page_type ?? "contact",
      });
      window.location.assign("/contact/thanks");
    } catch (err) {
      setStatus("error");
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={onSubmit} onFocusCapture={onFirstInteraction} className="max-w-[480px]" noValidate>
      {/* Honeypot: off-screen rather than display:none, which some bots skip. */}
      <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="company">Company</label>
        <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="flex flex-col gap-6">
        <div>
          <Label htmlFor="date">Your wedding date</Label>
          <input
            id="date"
            name="date"
            type="date"
            required
            className={field}
            onChange={(e) => {
              if (!dateTracked.current && e.currentTarget.value) {
                dateTracked.current = true;
                track("form_date_entered");
              }
            }}
          />
        </div>

        <div>
          <Label htmlFor="names">Your names</Label>
          <input id="names" name="names" type="text" required placeholder="Jordan + Riley" autoComplete="name" className={field} />
        </div>

        <div>
          <Label htmlFor="email">Email</Label>
          <input id="email" name="email" type="email" required placeholder="you@example.com" autoComplete="email" className={field} />
        </div>

        <div>
          <Label htmlFor="phone" optional>Phone</Label>
          <input id="phone" name="phone" type="tel" placeholder="(501) 555-0134" autoComplete="tel" className={field} />
        </div>

        <div>
          <Label htmlFor="venue" optional>Venue</Label>
          <input id="venue" name="venue" type="text" placeholder="Still deciding is fine" className={field} />
        </div>

        <div>
          <Label htmlFor="leadSource" optional>How did you hear about me</Label>
          <select id="leadSource" name="leadSource" defaultValue="" className={field}>
            <option value="">—</option>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <Label htmlFor="message" optional>Anything else</Label>
          <textarea
            id="message"
            name="message"
            rows={3}
            placeholder="Your venue, your plans, anything you want me to know"
            className={`${field} resize-y`}
          />
        </div>

        <button type="submit" disabled={status === "sending"} className="btn btn-fill mt-1 disabled:opacity-60">
          {status === "sending" ? "Sending…" : "Check My Date"}
        </button>

        {status === "error" && (
          <p role="alert" className="text-[14px] leading-relaxed text-espresso">
            {/* The server's message may or may not end in punctuation, so add it
                here rather than running two sentences together. */}
            {(error || "Something went wrong").replace(/[.!?]?$/, ".")} Please email me directly at{" "}
            <a href={`mailto:${site.email}`} className="underline underline-offset-2">
              {site.email}
            </a>{" "}
            and I&rsquo;ll pick it up from there.
          </p>
        )}
      </div>
    </form>
  );
}
