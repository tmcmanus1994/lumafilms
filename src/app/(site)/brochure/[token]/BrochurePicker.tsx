"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { addonAvailable, addonDisplayName, packageKey } from "@/lib/notion-config";
import { PACKAGE_COPY, addonImage } from "./copy";

/**
 * The picker (handoff 1.7). Exactly one package, any number of add-ons.
 *
 * Add-ons stay hidden until a package is chosen, then show only what that
 * package can take (addonAvailable — the same rule /api/brochure enforces).
 *
 * The running total is for the couple's benefit only — /api/brochure
 * recomputes it from Notion and that number is the one that gets saved.
 */

/** `included` is the row's "What is included" text from Notion. */
export type Row = { id: string; name: string; price: number; included?: string };

type Saved = { packageName: string; addonNames: string[]; total: number };

type Props = {
  token: string;
  packages: Row[];
  addons: Row[];
  schedulerUrl: string;
  confirmation: string;
  /** A pick already saved in Notion. The page opens on it, with a button to change it. */
  initialPick?: Saved & { packageId: string; addonIds: string[] };
};

const money = (n: number) => `$${n.toLocaleString()}`;

// Hover motion: transform/opacity/shadow only, and none of it for people who
// ask the OS for reduced motion.
const lift =
  "transition-[transform,box-shadow,border-color,background-color] duration-300 ease-out " +
  "hover:-translate-y-1 hover:shadow-[0_18px_40px_-18px_rgba(28,25,23,0.35)] " +
  "motion-reduce:transition-none motion-reduce:hover:translate-y-0";

export default function BrochurePicker({ token, packages, addons, schedulerUrl, confirmation, initialPick }: Props) {
  // A couple coming back after picking starts on their saved selection; the
  // picker underneath is pre-filled with it for when they hit "Change".
  const [packageId, setPackageId] = useState<string>(initialPick?.packageId ?? "");
  const [addonIds, setAddonIds] = useState<string[]>(initialPick?.addonIds ?? []);
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">(initialPick ? "done" : "idle");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Saved | null>(initialPick ?? null);
  // Whether a pick exists in Notion yet — a later save is a change.
  const isChange = saved !== null;

  // After a save the page stays where it is — no jump to the top (Travelle,
  // 2026-12-08). The picker collapsing can leave the confirmation's top tucked
  // under the site header on a phone; only then nudge it just into view.
  const doneRef = useRef<HTMLDivElement>(null);
  const justSaved = useRef(false);
  useEffect(() => {
    if (status !== "done" || !justSaved.current || !doneRef.current) return;
    justSaved.current = false;
    const { top } = doneRef.current.getBoundingClientRect();
    const headerH = document.querySelector("header.sticky")?.getBoundingClientRect().height ?? 0;
    if (top < headerH || top > window.innerHeight) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: top - headerH - 16, behavior: reduce ? "auto" : "smooth" });
    }
  }, [status]);

  const selectedPackage = packages.find((p) => p.id === packageId);

  const visibleAddons = useMemo(
    () => (selectedPackage ? addons.filter((a) => addonAvailable(selectedPackage.name, a.name)) : []),
    [addons, selectedPackage]
  );

  // Switching to a package that doesn't offer an add-on already ticked would
  // otherwise leave it selected but invisible — and still in the total.
  const effectiveAddonIds = useMemo(
    () => addonIds.filter((id) => visibleAddons.some((a) => a.id === id)),
    [addonIds, visibleAddons]
  );

  const total = useMemo(() => {
    const base = selectedPackage?.price ?? 0;
    return base + effectiveAddonIds.reduce((sum, id) => sum + (addons.find((a) => a.id === id)?.price ?? 0), 0);
  }, [addons, effectiveAddonIds, selectedPackage]);

  // Add-ons with a photo are featured as cards; the rest are listed below.
  const featuredAddons = visibleAddons.filter((a) => addonImage(a.name));
  const listedAddons = visibleAddons.filter((a) => !addonImage(a.name));
  const featuredCols =
    featuredAddons.length >= 4 ? "md:grid-cols-4" : featuredAddons.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2";

  function toggleAddon(id: string, checked: boolean) {
    // `checked` is read in the event handler and passed in. Reading
    // e.currentTarget inside the setState updater is what crashed the page:
    // React runs the updater after the handler returns, when currentTarget is
    // already null.
    setAddonIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)));
  }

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
        is_change: isChange,
      });
      setSaved({ packageName: data.packageName, addonNames: data.addonNames ?? [], total: data.total });
      justSaved.current = true;
      setStatus("done");
    } catch (err) {
      setStatus("error");
      setError((err as Error).message.replace(/[.!?]?$/, "."));
    }
  }

  if (status === "done" && saved) {
    return (
      <div ref={doneRef} className="reveal-in border-t hairline pt-10 text-center">
        <p className="eyebrow mb-3">Your Selection</p>
        <h2 className="display mb-3 text-[34px] md:text-[46px]">{saved.packageName}</h2>
        {saved.addonNames.length > 0 && (
          <p className="mb-2 text-[15px] leading-relaxed text-espresso">Plus {saved.addonNames.join(", ")}</p>
        )}
        <p className="display mb-8 text-[28px]">{money(saved.total)}</p>
        <p className="romantic mx-auto max-w-[520px] text-[20px] leading-normal md:text-[23px]">{confirmation}</p>
        <button
          type="button"
          onClick={() => {
            setStatus("idle");
            setError("");
          }}
          className="btn mt-9 transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
        >
          Change My Selection
        </button>
        <p className="mt-3 text-[13px] text-taupe">You can make changes until your contract is signed.</p>
      </div>
    );
  }

  return (
    <div>
      {/* Packages — pick one */}
      <fieldset>
        <legend className="eyebrow mb-3 block">Choose Your Package</legend>
        <h2 className="display mb-2 text-[30px] leading-tight md:text-[44px]">
          Packages Named After the Pets Who Run My House
        </h2>
        <p className="mb-10 text-[14px] text-taupe">Select one to continue.</p>

        <div className="grid gap-6 md:grid-cols-3 md:gap-5">
          {packages.map((p) => {
            const key = packageKey(p.name);
            const copy = key ? PACKAGE_COPY[key] : null;
            const checked = packageId === p.id;
            return (
              <label
                key={p.id}
                className={`group relative flex cursor-pointer flex-col border bg-bone px-6 pb-7 pt-9 ${lift} ${
                  checked ? "border-ink shadow-[0_18px_40px_-18px_rgba(28,25,23,0.35)]" : "border-linen-dark hover:border-ink"
                }`}
              >
                {copy?.featured && (
                  <span className="eyebrow absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-ink px-4 py-1.5 text-[11px] !text-bone">
                    Most Booked
                  </span>
                )}
                <input
                  type="radio"
                  name="package"
                  value={p.id}
                  checked={checked}
                  onChange={() => setPackageId(p.id)}
                  className="sr-only"
                />

                {copy && (
                  <span className="mx-auto block h-[96px] w-[96px] overflow-hidden rounded-full">
                    <Image
                      src={copy.image}
                      alt={`${p.name} the pet`}
                      width={96}
                      height={96}
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  </span>
                )}

                <span className="mt-5 text-center">
                  <span className="display block text-[30px]">{p.name}</span>
                  {copy && <span className="eyebrow mt-1 block text-[11px]">{copy.tagline}</span>}
                  <span className="display mt-3 block text-[32px]">{money(p.price)}</span>
                </span>

                {copy && (
                  <span className="mt-5 block border-t hairline pt-5 text-left">
                    {copy.lead && <span className="mb-2 block text-[13px] italic text-taupe">{copy.lead}</span>}
                    {copy.features.map((f) => (
                      <span key={f} className="mb-2 flex gap-2 text-[14px] leading-snug text-espresso">
                        <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-taupe" />
                        {f}
                      </span>
                    ))}
                  </span>
                )}

                {/* mt-auto pins the button to the card bottom so all three line
                    up, whatever the length of each feature list. */}
                <span className="mt-auto block pt-6">
                  <span className={`btn block text-center text-[13px] ${checked ? "btn-fill" : ""}`}>
                    {checked ? "Selected ✓" : `Choose ${p.name}`}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Add-ons — hidden until a package is chosen */}
      {selectedPackage && (
        <fieldset key={selectedPackage.id} className="reveal-in mt-16 border-t hairline pt-10">
          <legend className="sr-only">Make it yours</legend>
          <p className="eyebrow mb-3">Make It Yours</p>
          <p className="mb-8 text-[15px] leading-relaxed text-espresso">
            Build on {selectedPackage.name}. Select one or more services below (optional).
          </p>

          {/* Featured add-ons: the photo is the selection. */}
          {featuredAddons.length > 0 && (
            <div className={`grid grid-cols-2 gap-3 md:gap-5 ${featuredCols}`}>
              {featuredAddons.map((a) => {
                const img = addonImage(a.name)!;
                const checked = effectiveAddonIds.includes(a.id);
                return (
                  <label
                    key={a.id}
                    className={`group relative flex cursor-pointer flex-col overflow-hidden border bg-bone has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink ${lift} ${
                      checked ? "border-ink" : "border-linen-dark hover:border-ink"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => toggleAddon(a.id, e.target.checked)}
                      className="sr-only"
                    />
                    <span className="relative block aspect-[4/3] overflow-hidden">
                      <Image
                        src={img.src}
                        alt={img.alt}
                        fill
                        sizes="(min-width: 768px) 260px, 50vw"
                        className="object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                      {/* The checkbox, drawn over the photo. */}
                      <span
                        aria-hidden
                        className={`absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border text-[13px] transition-all duration-200 ${
                          checked ? "scale-100 border-ink bg-ink text-bone" : "border-bone/90 bg-ink/25 text-transparent group-hover:bg-ink/45"
                        }`}
                      >
                        ✓
                      </span>
                    </span>
                    <span className="flex flex-1 flex-col p-3.5 md:p-4">
                      <span className="display text-[17px] leading-tight md:text-[19px]">{addonDisplayName(a.name)}</span>
                      {a.included && (
                        <span className="mt-1.5 text-[12px] leading-snug text-espresso md:text-[13px]">{a.included}</span>
                      )}
                      <span className="mt-auto pt-3 text-[14px] text-ink">+{money(a.price)}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {/* Everything else, listed. */}
          {listedAddons.length > 0 && (
            <div className={`flex flex-col ${featuredAddons.length > 0 ? "mt-8" : ""}`}>
              {listedAddons.map((a) => {
                const checked = effectiveAddonIds.includes(a.id);
                return (
                  <label
                    key={a.id}
                    className={`group flex cursor-pointer items-center justify-between gap-4 border-b hairline px-2 py-4 transition-colors duration-200 ${
                      checked ? "bg-sand/50" : "hover:bg-sand/30"
                    }`}
                  >
                    <span className="flex items-start gap-3 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => toggleAddon(a.id, e.target.checked)}
                        className="mt-1 size-4 shrink-0 accent-ink"
                      />
                      <span>
                        <span className="block text-[15px] md:text-base">{addonDisplayName(a.name)}</span>
                        {a.included && <span className="mt-0.5 block text-[13px] leading-snug text-taupe">{a.included}</span>}
                      </span>
                    </span>
                    <span className="shrink-0 text-[15px] text-espresso">+{money(a.price)}</span>
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>
      )}

      {/* Total + submit */}
      <div className="sticky bottom-0 z-10 mt-12 border-t hairline bg-bone/95 py-5 backdrop-blur">
        <div className="mb-4 flex items-baseline justify-between">
          <span className="eyebrow">Your total</span>
          <span className="display text-[28px] tabular-nums transition-all duration-300">{money(total)}</span>
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={!packageId || status === "saving"}
          className="btn btn-fill w-full transition-transform duration-200 enabled:hover:-translate-y-0.5 disabled:opacity-50 motion-reduce:transition-none motion-reduce:enabled:hover:translate-y-0"
        >
          {status === "saving"
            ? "Saving…"
            : !packageId
              ? "Select a package to continue"
              : isChange
                ? "Save My Changes"
                : "Confirm My Package"}
        </button>
        {status === "error" && (
          <p role="alert" className="mt-3 text-[14px] leading-relaxed text-espresso">
            {error} Please reply to my email and I&rsquo;ll sort it out.
          </p>
        )}
        {isChange && status !== "saving" && (
          <button
            type="button"
            onClick={() => setStatus("done")}
            className="mt-3 block w-full text-center text-[13px] text-taupe underline underline-offset-2 transition-colors hover:text-ink"
          >
            Never mind — keep my current selection
          </button>
        )}
        <p className="mt-4 text-center text-[13px] text-taupe">
          Rather talk it through first?{" "}
          <a
            href={schedulerUrl}
            target="_blank"
            rel="noopener"
            className="underline underline-offset-2 transition-colors hover:text-ink"
          >
            Grab a time with me
          </a>
        </p>
      </div>
    </div>
  );
}
