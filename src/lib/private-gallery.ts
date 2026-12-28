/*
 * Code-protected couple galleries.
 *
 * This repository is public, so a couple who asked for full privacy can't live
 * in content/weddings: their film links would be readable on GitHub no matter
 * what the page itself asks for. Their gallery comes from two server-only
 * environment variables in Vercel instead:
 *
 *   PRIVATE_GALLERY_<NAME>       the wedding record (same shape as a file in
 *                                content/weddings) as JSON, plus a random "key"
 *   PRIVATE_GALLERY_<NAME>_CODE  the code the couple types to open the page
 *
 * <NAME> is the page's address in capitals, dashes as underscores. next.config
 * serves each one at /couples/<name>. Change the code in Vercel and redeploy:
 * everyone who opened the page with the old code is asked again.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Wedding } from "./content";

type Gallery = { wedding: Wedding; key: string; code: string };

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function getPrivateGallery(slug: string): Gallery | null {
  if (!SLUG_RE.test(slug)) return null;
  const name = `PRIVATE_GALLERY_${slug.toUpperCase().replace(/-/g, "_")}`;
  const raw = process.env[name];
  const code = normalize(process.env[`${name}_CODE`] ?? "");
  if (!raw || !code) return null;

  try {
    const { key, ...data } = JSON.parse(raw);
    if (typeof key !== "string" || key.length < 32) return null;
    return { wedding: { ...data, slug, public: false } as Wedding, key, code };
  } catch {
    // Never log the value: it holds the film links.
    console.error(`${name} is not valid JSON`);
    return null;
  }
}

/** Phones add capitals and stray spaces, so neither counts. */
const normalize = (s: string) => s.replace(/\s+/g, "").toLowerCase();

const sign = (g: Gallery, text: string) => createHmac("sha256", g.key).update(text).digest();

export function codeMatches(g: Gallery, attempt: string): boolean {
  return timingSafeEqual(sign(g, normalize(attempt)), sign(g, g.code));
}

export const cookieName = (slug: string) => `luma_private_${slug}`;

/** Signed with the gallery's key, so the cookie can't be made up from this file. */
export function unlockToken(g: Gallery): string {
  return sign(g, `unlocked:${g.wedding.slug}:${g.code}`).toString("base64url");
}

export function isUnlocked(g: Gallery, cookie: string | undefined): boolean {
  if (!cookie) return false;
  const given = Buffer.from(cookie);
  const expected = Buffer.from(unlockToken(g));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
