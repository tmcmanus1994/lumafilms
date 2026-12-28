import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import {
  cardStill,
  cookieName,
  getPrivateGallery,
  isUnlocked,
  sharesCard,
} from "@/lib/private-gallery";
import { site } from "@/lib/site";
import PortalView from "../../PortalView";
import CodeGate from "./CodeGate";

/*
 * Code-protected gallery, served at /couples/<slug> by a rewrite in next.config.
 * Always rendered per request: until the code checks out, the response holds
 * the couple's names and nothing about their films.
 */
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  // Says nothing about the couple, since a link preview shows before the code.
  const plain: Metadata = {
    title: "Private Gallery",
    description: "A private wedding gallery by Luma Films. It opens with a code.",
    robots: { index: false, follow: false },
  };

  // The link sent to the couple can carry a still from their film instead.
  const { slug } = await params;
  const { s } = await searchParams;
  const gallery = getPrivateGallery(slug);
  if (!gallery || !sharesCard(gallery, s) || !cardStill(gallery)) return plain;

  const { couple } = gallery.wedding;
  return {
    ...plain,
    openGraph: {
      title: `${couple}: Your Wedding Films`,
      description: "Your films are ready. Open them with the code I sent you.",
      siteName: site.name,
      type: "website",
      images: [
        { url: `/couples/private/${slug}/card/${s}`, width: 1200, height: 630, alt: couple },
      ],
    },
  };
}

export default async function PrivateGalleryPage({ params }: Props) {
  const { slug } = await params;
  const gallery = getPrivateGallery(slug);
  if (!gallery) notFound();

  const jar = await cookies();
  if (!isUnlocked(gallery, jar.get(cookieName(slug))?.value)) {
    return <CodeGate slug={slug} couple={gallery.wedding.couple} email={site.email} />;
  }

  return <PortalView w={gallery.wedding} />;
}
