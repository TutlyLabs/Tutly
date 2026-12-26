import { cache } from "react";
import type { Metadata } from "next";

import { PublicFrame } from "@/components/portfolio/PublicFrame";
import { LinkIsOver } from "@/components/track/LinkIsOver";
import { sizeWords } from "@/components/track/words";
import { api } from "@/trpc/server";

import { SharedTracker } from "./SharedTracker";

interface Props {
  params: Promise<{ key: string }>;
}

/** Null when the link was ended or never existed. */
const getList = cache(async (key: string) =>
  api.planner.shared({ key }).catch(() => null),
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  const list = await getList(key);
  // For those who have the link, not for search engines.
  const robots = { index: false, follow: false };
  if (!list) return { title: "Tracker · Tutly", robots };
  const description =
    list.kind === "LIST"
      ? `${sizeWords(list)}. Use the same list, at your own pace.`
      : "A little every day. Use it too, at your own pace.";
  return {
    title: `${list.title} · Tutly`,
    description,
    robots,
    openGraph: {
      title: list.title,
      description,
      images: [{ url: "/logo-with-bg.png", width: 400, height: 400 }],
    },
    twitter: { card: "summary", title: list.title, description },
  };
}

export default async function SharedTrackerPage({ params }: Props) {
  const { key } = await params;
  const list = await getList(key);
  return (
    <PublicFrame>
      {list ? <SharedTracker linkKey={key} list={list} /> : <LinkIsOver />}
    </PublicFrame>
  );
}
