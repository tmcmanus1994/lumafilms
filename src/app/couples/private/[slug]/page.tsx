import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { cookieName, getPrivateGallery, isUnlocked } from "@/lib/private-gallery";
import { site } from "@/lib/site";
import PortalView from "../../PortalView";
import CodeGate from "./CodeGate";

/*
 * Code-protected gallery, served at /couples/<slug> by a rewrite in next.config.
 * Always rendered per request: until the code checks out, the response holds
 * the couple's names and nothing about their films.
 */
export const dynamic = "force-dynamic";

// Says nothing about the couple, since a link preview shows before the code.
export const metadata: Metadata = {
  title: "Private Gallery",
  description: "A private wedding gallery by Luma Films. It opens with a code.",
  robots: { index: false, follow: false },
};

export default async function PrivateGalleryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const gallery = getPrivateGallery(slug);
  if (!gallery) notFound();

  const jar = await cookies();
  if (!isUnlocked(gallery, jar.get(cookieName(slug))?.value)) {
    return <CodeGate slug={slug} couple={gallery.wedding.couple} email={site.email} />;
  }

  return <PortalView w={gallery.wedding} />;
}
