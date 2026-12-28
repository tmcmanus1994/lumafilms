import { cardStill, getPrivateGallery, sharesCard } from "@/lib/private-gallery";

/*
 * The picture in a private gallery's link preview. Served from here so the
 * page never names where the still lives, and only at an address holding the
 * gallery's preview word.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; word: string }> },
) {
  const { slug, word } = await params;
  const gallery = getPrivateGallery(slug);
  const still = gallery && sharesCard(gallery, word) ? cardStill(gallery) : null;
  if (!still) return new Response("Not found", { status: 404 });

  const image = await fetch(still, { headers: { Accept: "image/jpeg" }, cache: "no-store" });
  const type = image.headers.get("content-type") ?? "";
  if (!image.ok || !type.startsWith("image/")) {
    return new Response("Not available", { status: 502 });
  }

  return new Response(await image.arrayBuffer(), {
    headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" },
  });
}
