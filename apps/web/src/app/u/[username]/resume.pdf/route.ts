import { drawResume } from "@/components/portfolio/resume";

import { getPageToPassOn } from "../get-page";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ username: string }> },
) {
  const page = await getPageToPassOn((await params).username);
  if (!page) return new Response(null, { status: 404 });
  const name = encodeURIComponent(`${page.name}, resume.pdf`);
  return new Response(await drawResume(page), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="resume.pdf"; filename*=UTF-8''${name}`,
      // The page can be closed or changed at any time.
      "Cache-Control": "private, no-store",
    },
  });
}
