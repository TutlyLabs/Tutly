import { drawWork } from "@/components/portfolio/share-picture";

import { getPageToPassOn } from "../../get-page";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ username: string; id: string }> },
) {
  const { username, id } = await params;
  const page = await getPageToPassOn(username);
  const work = page?.work.find((each) => each.id === id);
  return page && work
    ? drawWork(page, work)
    : new Response(null, { status: 404 });
}
