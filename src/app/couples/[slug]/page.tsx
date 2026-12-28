import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { filmImage, getWedding, getWeddings } from "@/lib/content";
import PasscodeGate, { verifyPasscode } from "./passcode";
import PortalView from "../PortalView";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getWeddings().map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const w = getWedding(slug);
  if (!w) return {};
  const image = filmImage(w);
  return {
    title: `${w.couple} — Your Films`,
    // Still noindex, but couples text these links to family — so the preview
    // should show a frame from their own film, not the site's default card.
    robots: { index: false, follow: false },
    openGraph: {
      title: `${w.couple} — Your Wedding Films`,
      description: `${w.couple}'s wedding films from ${w.venue.name}, by Luma Films.`,
      images: image ? [image] : undefined,
    },
  };
}

export default async function PortalPage({ params }: Props) {
  const { slug } = await params;
  const w = getWedding(slug);
  if (!w) notFound();

  // Optional passcode (off by default — couples share these links with family)
  if (w.passcode) {
    const jar = await cookies();
    const unlocked = jar.get(`luma_gallery_${w.slug}`)?.value === "ok";
    if (!unlocked) {
      return <PasscodeGate slug={w.slug} couple={w.couple} action={verifyPasscode} />;
    }
  }

  return <PortalView w={w} />;
}
