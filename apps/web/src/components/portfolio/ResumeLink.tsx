import { Download } from "lucide-react";

import { isCapacitorBuild } from "@/lib/native";
import { publicPath } from "@/lib/work-path";
import { Button } from "@tutly/ui/button";

import type { Page } from "./types";
import { drawable } from "./drawable";
import { rowsOf } from "./types";

/** Why there is no resume yet, in words for the owner; `null` when there is. */
export function resumeWaitsFor(page: Page): string | null {
  // The phone app opens it on the website, where nobody is signed in.
  if (isCapacitorBuild && !page.isOpen)
    return "To get your resume, open your page on a computer.";
  if (!drawable(page.name))
    return "To get your resume, write your name in English letters.";
  return page.work.length > 0 ||
    page.certificates.length > 0 ||
    rowsOf(page.profile?.experiences).length > 0
    ? null
    : "Your resume is made from this page. Add some work first.";
}

export const ResumeLink = ({
  name,
  address,
}: {
  name: string;
  address: string;
}) => (
  <Button asChild variant="secondary">
    <a
      href={`${publicPath(address)}/resume.pdf`}
      download={`${name}, resume.pdf`}
    >
      <Download />
      Resume
    </a>
  </Button>
);
