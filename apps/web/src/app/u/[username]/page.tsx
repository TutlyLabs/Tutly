import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Portfolio } from "@/components/portfolio/Portfolio";
import { PrivateProfile } from "@/components/portfolio/PrivateProfile";
import { PublicFrame } from "@/components/portfolio/PublicFrame";
import { PublicProfile } from "@/components/portfolio/PublicProfile";
import { NOT_LISTED, profileMeta } from "@/components/portfolio/share-meta";

import { getPage } from "./get-page";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const page = await getPage(username);

  return page
    ? profileMeta(page, username)
    : {
        title: "Profile · Tutly",
        description: "This profile is private.",
        robots: NOT_LISTED,
      };
}

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const page = await getPage(username);
  if (page?.handle && page.handle !== username) redirect(`/u/${page.handle}`);
  return (
    <PublicProfile address={username}>
      <PublicFrame>
        {page ? <Portfolio page={page} /> : <PrivateProfile />}
      </PublicFrame>
    </PublicProfile>
  );
}
