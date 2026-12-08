/*
 * Brochure link tokens (handoff 1.6).
 *
 * Token = {projectId}.{sig}, where projectId is the Notion page ID without
 * dashes and sig is the first 20 characters of a base64url HMAC-SHA256 of that
 * ID. No database field is needed: the link is derivable and verifiable.
 *
 * 20 characters of base64url is 120 bits, so a link cannot be guessed. The
 * comparison is constant-time so a wrong signature leaks nothing about how
 * wrong it was.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { site } from "./site";

const SIG_LENGTH = 20;

function secret(): string {
  const s = process.env.BROCHURE_SECRET;
  if (!s) throw new Error("BROCHURE_SECRET is not set");
  return s;
}

const strip = (id: string) => id.replace(/-/g, "");

function sign(projectId: string): string {
  return createHmac("sha256", secret())
    .update(strip(projectId))
    .digest("base64url")
    .slice(0, SIG_LENGTH);
}

export function brochureToken(projectId: string): string {
  return `${strip(projectId)}.${sign(projectId)}`;
}

/**
 * `base` is the origin the link should open on. Production always uses the
 * canonical domain; a preview must pass its own origin, because site.url is the
 * production domain on every deployment — a preview link built from it opens
 * production, where the brochure route may not exist yet.
 */
export function brochureUrl(projectId: string, base: string = site.url): string {
  return `${base.replace(/\/$/, "")}/brochure/${brochureToken(projectId)}`;
}

/** Returns the dashless project ID, or null for anything that doesn't verify. */
export function verifyBrochureToken(token: string): string | null {
  const [id, sig] = (token ?? "").split(".");
  if (!id || !sig || !/^[0-9a-f]{32}$/.test(id) || sig.length !== SIG_LENGTH) return null;

  const expected = Buffer.from(sign(id));
  const given = Buffer.from(sig);
  if (expected.length !== given.length) return null;
  return timingSafeEqual(expected, given) ? id : null;
}
