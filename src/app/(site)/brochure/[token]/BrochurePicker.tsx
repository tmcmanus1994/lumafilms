"use client";

import { useMemo, useState } from "react";
import { track } from "@/lib/analytics";

/**
 * The picker (handoff 1.7). Exactly one package, any number of add-ons.
 *
 * The running total here is for the couple's benefit only — /api/brochure
 * recomputes it from Notion and that number is the one that gets saved.
 */

export type Row = { id: string; name: string; price: number; included: string };

type Props = {
  token: string;
  packages: Row[];
  addons: Row[];
  /** Lowercased add-on names each package already includes. */
  includedByPackageId: Record<string, string[]>;
  schedulerUrl: string;
  confirmation: string;
};

const money = (n: number) => `$${n.toLocaleString()}`;

export default function BrochurePicker({
  token,
  packages,
  addons,
  includedByPackageId,
  schedulerUrl,
  confirmation,
}: Props) {
  const [packageId, setPackageId] = useState<string>("");
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ packageName: string; addonNames: string[]; total: number } | null>(null);

  // Hide add-ons the chosen package already includes. An add-on whose name
  // matches nothing in the map stays visible on purpose — a rename in Notion
  // must never silently hide something a couple could have bought.
  const visibleAddons = useMemo(() => {
    const included = includedByPackageId[packageId] ?? [];
    return addons.filter((a) => !included.includes(a.name.toLowerCase().trim()));
  }, [addons, includedByPackageId, packageId]);

  // Dropping a package that includes an add-on already ticked would otherwise
  // leave it selected but invisible.
  const effectiveAddonIds = useMemo(
    () => addonIds.filter((id) => visibleAddons.some((a) => a.id === id)),
    [addonIds, visibleAddons]
  );

  const total = useMemo(() => {
    const pkg = packages.find((p) => p.id === packageId);
    const base = pkg?.price ?? 0;
    return base + effectiveAddonIds.reduce((sum, id) => sum + (addons.find((a) => a.id === id)?.price ?? 0), 0);
  }, [addons, effectiveAddonIds, packageId, packages]);

  async function submit() {
    if (!packageId) return;
    setStatus("saving");
    setError("");
    try {
      const res = await fetch("/api/brochure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, packageId, addonIds: effectiveAddonIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong");

      track("brochure_pick", {
        package: data.packageName,
        addon_count: (data.addonNames ?? []).length,
        total: data.total,
      });
      setSaved({ packageName: data.packageName, addonNames: data.addonNames ?? [], total: data.total });
      setStatus("done");
    } catch (err) {
      setStatus("error");
      setError((err as Error).message);
    }
  }

  if (status === "done" && saved) {
    return (
      <div className="border-t hairline pt-8">
        <p className="eyebrow mb-3">Your Selection</p>
        <h2 className="display mb-4 text-[30px] md:text-[40px]">{saved.packageName}</h2>
        {saved.addonNames.length > 0 && (
          <p className="mb-2 text-[15px] leading-relaxed text-espresso">
            Plus {saved.addonNames.join(", ")}
          </p>
        )}
        <p className="display mb-6 text-[24px]">{money(saved.total)}</p>
        <p className="romantic text-[19px] leading-normal md:text-[22px]">{confirmation}</p>
      </div>
    );
  }

  return (
    <div>
      {/* Packages — pick one */}
      <fieldset className="border-t hairline pt-8">
        <legend className="sr-only">Select a package</legend>
        <p className="eyebrow mb-6">Select a package below (required, pick one)</p>
        <div className="flex flex-col gap-4">
          {packages.map((p) => {
            const checked = packageId === p.id;
            return (
              <label
                key={p.id}
                className={`block cursor-pointer border p-5 transition-colors md:p-6 ${
                  checked ? "border-ink bg-sand/40" : "border-taupe hover:border-ink"
                }`}
              >
                <span className="flex items-baseline justify-between gap-4">
                  <span className="display text-[22px] md:text-[26px]">{p.name}</span>
                  <span className="display shrink-0 text-[20px]">{money(p.price)}</span>
                </span>
                <input
                  type="radio"
                  name="package"
                  value={p.id}
                  checked={checked}
                  onChange={() => setPackageId(p.id)}
                  className="sr-only"
                />
                {p.included && (
                  <span className="mt-3 block whitespace-pre-line text-[15px] leading-relaxed text-espresso">
                    {p.included}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Add-ons — optional, multi-select */}
      <fieldset className="mt-12 border-t hairline pt-8">
        <legend className="sr-only">Make it yours</legend>
        <p className="eyebrow mb-3">Make It Yours</p>
        <p className="mb-6 text-[15px] leading-relaxed text-espresso">
          Build on any package. Select one or more services below (optional)
        </p>
        <div className="flex flex-col">
          {visibleAddons.map((a) => {
            const checked = effectiveAddonIds.includes(a.id);
            return (
              <label
                key={a.id}
                className="flex cursor-pointer items-center justify-between gap-4 border-b hairline py-4"
              >
                <span className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setAddonIds((prev) =>
                        e.currentTarget.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id)
                      )
                    }
                    className="size-4 accent-ink"
                  />
                  <span className="text-[15px] md:text-base">{a.name}</span>
                </span>
                <span className="shrink-0 text-[15px] text-espresso">{money(a.price)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Total + submit */}
      <div className="sticky bottom-0 mt-10 border-t hairline bg-bone/95 py-5 backdrop-blur">
        <div className="mb-4 flex items-baseline justify-between">
          <span className="eyebrow">Your total</span>
          <span className="display text-[26px]">{money(total)}</span>
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={!packageId || status === "saving"}
          className="btn btn-fill w-full disabled:opacity-50"
        >
          {status === "saving" ? "Saving…" : packageId ? "Confirm My Package" : "Select a package to continue"}
        </button>
        {status === "error" && (
          <p role="alert" className="mt-3 text-[14px] leading-relaxed text-espresso">
            {error} Please reply to my email and I&rsquo;ll sort it out.
          </p>
        )}
        <p className="mt-4 text-center text-[13px] text-taupe">
          Rather talk it through first?{" "}
          <a href={schedulerUrl} target="_blank" rel="noopener" className="underline underline-offset-2">
            Grab a time with me
          </a>
        </p>
      </div>
    </div>
  );
}
