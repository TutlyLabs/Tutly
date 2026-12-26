import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { RunView } from "@/components/portfolio/RunView";
import { NOT_LISTED } from "@/components/portfolio/share-meta";
import { api } from "@/trpc/server";

import { getPage } from "../../get-page";

type Params = Promise<{ username: string; id: string }>;

async function getWork(params: Params) {
  const { username, id } = await params;
  const page = await getPage(username);
  const work = page?.work.find((each) => each.id === id);
  return page && work?.kind === "RUN" ? { page, work } : null;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const found = await getWork(params);
  return {
    title: found ? `${found.work.title} by ${found.page.name}` : "Tutly",
    robots: NOT_LISTED,
  };
}

export default async function RunPage({ params }: { params: Params }) {
  const { username, id } = await params;
  const found = await getWork(params);
  const project =
    found &&
    (await api.portfolio.run({ address: username, id }).catch(() => null));
  if (!project) notFound();
  return <RunView {...found} project={project} address={username} />;
}
