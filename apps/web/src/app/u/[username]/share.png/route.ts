import { drawProfile } from "@/components/portfolio/share-picture";

import { getPage } from "../get-page";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ username: string }> },
) {
  const page = await getPage((await params).username);
  return page ? drawProfile(page) : new Response(null, { status: 404 });
}
