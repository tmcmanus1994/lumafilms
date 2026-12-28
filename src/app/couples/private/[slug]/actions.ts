"use server";

import { cookies } from "next/headers";
import { codeMatches, cookieName, getPrivateGallery, unlockToken } from "@/lib/private-gallery";

export type GateState = { wrong: boolean };

export async function openGallery(_prev: GateState, formData: FormData): Promise<GateState> {
  const slug = String(formData.get("slug") ?? "");
  const attempt = String(formData.get("code") ?? "").slice(0, 200);
  const gallery = getPrivateGallery(slug);

  if (!gallery || !codeMatches(gallery, attempt)) {
    // Slows down guessing without a real person noticing.
    await new Promise((r) => setTimeout(r, 700));
    return { wrong: true };
  }

  // Setting the cookie re-renders the page, now with the films.
  const jar = await cookies();
  jar.set(cookieName(slug), unlockToken(gallery), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
    path: "/couples",
  });
  return { wrong: false };
}
