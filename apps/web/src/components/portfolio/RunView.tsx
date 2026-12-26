import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { publicPath } from "@/lib/work-path";
import { PersonAvatar } from "@tutly/ui/person-avatar";

import type { Page, Project, Work } from "./types";
import { ReportButton } from "./ReportButton";
import { RunProject } from "./RunProject";
import { TakeDown } from "./TakeDown";

/** The work alone, with one line above it that always says whose it is. */
export function RunView({
  page,
  work,
  project,
  address,
}: {
  page: Page;
  work: Work;
  project: Project;
  address: string;
}) {
  return (
    <div className="bg-background flex h-dvh flex-col">
      <header className="border-line flex h-13 shrink-0 items-center gap-2.5 border-b pr-3 pl-2 md:pr-4.5 md:pl-3">
        <Link
          href={publicPath(address)}
          aria-label={`Back to ${page.name}`}
          className="hover:bg-soft grid size-9 shrink-0 place-items-center rounded-full"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <PersonAvatar
          accountId={page.id ?? page.handle}
          src={page.image}
          size={30}
        />
        <p className="flex min-w-0 flex-1 gap-x-2.5 max-md:flex-col max-md:leading-tight">
          <b className="truncate font-semibold">{work.title}</b>
          <span className="text-muted-foreground max-md:text-micro truncate">
            Made by {page.name}
          </span>
        </p>
        {page.canTakeDown ? (
          <TakeDown
            address={address}
            id={work.id}
            isTakenDown={work.takenDown !== null}
          />
        ) : (
          <ReportButton address={address} id={work.id} />
        )}
      </header>
      <main className="min-h-0 flex-1">
        <RunProject
          project={project}
          title={work.title}
          picture={work.picture}
        />
      </main>
    </div>
  );
}
