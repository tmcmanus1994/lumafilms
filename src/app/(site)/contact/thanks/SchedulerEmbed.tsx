"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import { site } from "@/lib/site";

/**
 * The 20-minute intro call booking page (handoff 1.10).
 *
 * Google Calendar appointment schedule, framed in Google's embed mode
 * (`site.schedulerEmbedUrl`). Falls back to a button to the full booking page
 * (`site.schedulerUrl`) when the iframe doesn't load.
 *
 * `form_submit` is no longer fired here. The site's own form fires it on a real
 * submit (InquiryForm), so counting it again on this page would double it.
 */
export default function SchedulerEmbed() {
  const [state, setState] = useState<"loading" | "loaded" | "blocked">("loading");

  return (
    <div className="w-full">
      {state !== "blocked" ? (
        <div className="relative w-full overflow-hidden border hairline bg-bone" style={{ minHeight: 820 }}>
          {state === "loading" && (
            <p className="absolute inset-x-0 top-24 text-center text-[13px] text-taupe">
              Loading the calendar…
            </p>
          )}
          <iframe
            src={site.schedulerEmbedUrl}
            title="Book a 20-minute call with Luma Films"
            className="relative block h-[820px] w-full"
            loading="lazy"
            onLoad={() => setState("loaded")}
            onError={() => setState("blocked")}
          />
        </div>
      ) : (
        <a
          href={site.schedulerUrl}
          target="_blank"
          rel="noopener"
          className="btn btn-fill block text-center"
          onClick={() => track("outbound_click", { link_url: site.schedulerUrl })}
        >
          Book a 20-Minute Call →
        </a>
      )}

      <p className="mt-4 text-[13px] leading-relaxed text-taupe">
        Calendar not showing?{" "}
        <a
          href={site.schedulerUrl}
          target="_blank"
          rel="noopener"
          className="underline underline-offset-4"
          data-track="outbound_click"
          data-track-label="scheduler_fallback"
        >
          Open it in a new tab
        </a>
        .
      </p>
    </div>
  );
}
