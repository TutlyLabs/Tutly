import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { api } from "@/trpc/server";
import { Portfolio } from "@/components/portfolio/Portfolio";
import { PrivateProfile } from "@/components/portfolio/PrivateProfile";
import { PublicFrame } from "@/components/portfolio/PublicFrame";
import { PublicProfile } from "@/components/portfolio/PublicProfile";

const getPage = cache(async (username: string) => {
  const page = await api.users.getPublicProfile({ username }).catch(() => null);
  return page && !("isPrivate" in page) ? page : null;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const page = await getPage(username);

  // Search engines are kept off profile pages until a student opts in to being
  // found; `robots` is the single place that choice will flip.
  const robots = { index: false, follow: false } as const;

  if (!page) {
    return {
      title: "Profile · Tutly",
      description: "This profile is private.",
      robots,
    };
  }

  const role = `${page.role.charAt(0)}${page.role.slice(1).toLowerCase()} at Tutly`;
  const headline = page.profile?.headline;
  const description = headline ? `${headline} · ${role}` : role;

  return {
    title: `${page.name} · Tutly`,
    description,
    robots,
    openGraph: {
      title: `${page.name} · Tutly`,
      description,
      images: [
        { url: page.image ?? "/logo-with-bg.png", width: 400, height: 400 },
      ],
      type: "profile",
    },
    twitter: {
      card: "summary",
      title: `${page.name} · Tutly`,
      description,
      images: [page.image ?? "/logo-with-bg.png"],
    },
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
