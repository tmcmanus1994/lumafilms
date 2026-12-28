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
 *   PRIVATE_GALLERY_<NAME>_CARD  optional. A random word that turns on a link
 *                                preview with their highlight still, only for
 *                                the address ending in ?s=<that word>. The
 *                                plain address keeps the site's own preview.
 *                                A preview loads before any code is typed, so
 *                                anyone who has that longer link sees the still.
 *
 * <NAME> is the page's address in capitals, dashes as underscores. next.config
 * serves each one at /couples/<name>. Change the code in Vercel and redeploy:
 * everyone who opened the page with the old code is asked again.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Wedding } from "./content";

type Gallery = { wedding: Wedding; key: string; code: string; card: string };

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
    const card = process.env[`${name}_CARD`]?.trim() ?? "";
    return { wedding: { ...data, slug, public: false } as Wedding, key, code, card };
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

/** The link-preview word, when the gallery has one and `given` is it. */
export function sharesCard(g: Gallery, given: unknown): boolean {
  return (
    typeof given === "string" &&
    g.card.length >= 8 &&
    timingSafeEqual(sign(g, given), sign(g, g.card))
  );
}

/** Their highlight still at link-preview size, cropped by Vimeo's image service. */
export function cardStill(g: Gallery): string | null {
  const poster = g.wedding.highlight?.poster ?? "";
  return /^https:\/\/i\.vimeocdn\.com\/video\/[\w-]+-d_\w+/.test(poster)
    ? poster.replace(/-d_\w+/, "-d_1200x630")
    : null;
}
