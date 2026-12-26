import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PublicFrame } from "@/components/portfolio/PublicFrame";
import { NOT_LISTED, workMeta } from "@/components/portfolio/share-meta";
import { WorkView } from "@/components/portfolio/WorkView";
import { api } from "@/trpc/server";

import { getPage } from "../get-page";

type Params = Promise<{ username: string; id: string }>;

async function getWork(params: Params) {
  const { username, id } = await params;
  const page = await getPage(username);
  const work = page?.work.find((each) => each.id === id);
  return page && work ? { page, work, address: username } : null;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const found = await getWork(params);
  return found
    ? workMeta(found.page, found.work, found.address)
    : { title: "Tutly", robots: NOT_LISTED };
}

export default async function WorkPage({ params }: { params: Params }) {
  const found = await getWork(params);
  if (!found) notFound();
  const { work, address } = found;
  const project =
    work.kind === "RUN"
      ? await api.portfolio.run({ address, id: work.id }).catch(() => null)
      : null;
  return (
    <PublicFrame>
      <WorkView {...found} project={project} />
    </PublicFrame>
  );
}
