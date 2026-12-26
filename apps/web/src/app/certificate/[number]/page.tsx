import type { Metadata } from "next";

import { CheckView } from "@/components/certificate/CheckView";
import { PublicFrame } from "@/components/portfolio/PublicFrame";
import { api } from "@/trpc/server";

type Params = Promise<{ number: string }>;

const typedIn = async (params: Params) =>
  decodeURIComponent((await params).number).slice(0, 40);

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  return {
    title: `Certificate ${await typedIn(params)} · Tutly`,
    description: "Check whether this certificate is real.",
    robots: { index: false, follow: false },
  };
}

export default async function CheckPage({ params }: { params: Params }) {
  const typed = await typedIn(params);
  const answer = await api.certificates.check({ number: typed });
  return (
    <PublicFrame>
      <CheckView answer={answer} typed={typed} />
    </PublicFrame>
  );
}
