import type { Metadata } from "next";

import { PublicFrame } from "@/components/portfolio/PublicFrame";

import { SeatForYou } from "./SeatForYou";

const title = "A friend keeps a seat for you";
const description = "Study together in Tutly: one timer for everybody.";

// Nothing about the room, because only the same college may see it.
export const metadata: Metadata = {
  title: `${title} · Tutly`,
  description,
  robots: { index: false, follow: false },
  openGraph: {
    title,
    description,
    images: [{ url: "/logo-with-bg.png", width: 400, height: 400 }],
  },
  twitter: { card: "summary", title, description },
};

export default async function InvitationPage({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  return (
    <PublicFrame>
      <SeatForYou linkKey={key} />
    </PublicFrame>
  );
}
