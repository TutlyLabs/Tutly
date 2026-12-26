"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ClipboardList, ExternalLink, Pencil } from "lucide-react";

import ContentPreview from "@/components/ContentPreview";
import { Navigate } from "@/components/auth/Navigate";
import { useHeading } from "@/components/shell/heading";
import { ALL_WORK, editWorkHref } from "@/components/teach/work-links";
import { useCan } from "@/lib/permissions/client";
import { capital, dayName, onDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Parts } from "@tutly/ui/parts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { TabRow } from "@tutly/ui/tab-row";

import { OneSkeleton } from "./OneSkeleton";
import { Results } from "./Results";
import { TestList } from "./TestList";
import { useBatches } from "./use-batches";

export type StaffWorkPage = RouterOutputs["staffWork"]["one"];
type Tab = "results" | "tests" | "task";

const PAGE = "mx-auto max-w-[73.5rem]";

const pageHref = (id: string, tab: Tab) =>
  `/assignments/detail?id=${id}${tab === "results" ? "" : `&tab=${tab}`}`;

export default function StaffAssignment({
  assignmentId,
}: {
  assignmentId: string;
}) {
  const { data, isError, error, refetch } = api.staffWork.one.useQuery({
    assignmentId,
  });
  useHeading(
    "Assignments",
    data ? `${ALL_WORK}?course=${data.course.id}` : ALL_WORK,
  );
  if (data)
    return data.mode === "CODE" ? (
      <Navigate to={`/exercises/results?id=${assignmentId}`} />
    ) : (
      <Loaded work={data} />
    );
  if (!isError) return <OneSkeleton />;
  return error.data?.code === "NOT_FOUND" ? (
    <div className={PAGE}>
      <p className="text-muted-foreground mb-4">
        This assignment is not there any more, or it belongs to another course.
      </p>
      <Button asChild variant="secondary">
        <Link href={ALL_WORK}>All assignments</Link>
      </Button>
    </div>
  ) : (
    <LoadError onRetry={() => void refetch()} className={PAGE} />
  );
}

function Loaded({ work }: { work: StaffWorkPage }) {
  const wanted = useSearchParams().get("tab");
  const canEdit = useCan("assignment", "update");
  const batches = useBatches(work.id, work.course.id);
  const tabs = [
    { name: "results" as const, label: "Results" },
    ...(work.mode === "EXTERNAL_LINK"
      ? []
      : [
          {
            name: "tests" as const,
            label: "Tests",
            count: work.tests.length || undefined,
          },
        ]),
    { name: "task" as const, label: "Task" },
  ];
  const tab = tabs.find(({ name }) => name === wanted)?.name ?? "results";
  // Changes the address without asking the server for the page again.
  const open = (id: string, name: Tab) =>
    window.history.replaceState(null, "", pageHref(id, name));

  return (
    <div className={PAGE}>
      <Head work={work} canEdit={canEdit} />
      <div className="my-5 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow<Tab>
          label="Parts of the assignment"
          tabs={tabs}
          value={tab}
          onChange={(name) => open(work.id, name)}
        />
        {batches.length > 1 && (
          <Select value={work.id} onValueChange={(id) => open(id, tab)}>
            <SelectTrigger
              aria-label="Batch"
              className="bg-soft dark:bg-soft w-auto max-w-64 rounded-full border-transparent px-4.5 font-semibold"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {batches.map(({ id, label }) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {tab === "results" ? (
        <Results work={work} />
      ) : tab === "tests" ? (
        <TestList work={work} canEdit={canEdit} />
      ) : (
        <Task work={work} />
      )}
    </div>
  );
}

function Head({ work, canEdit }: { work: StaffWorkPage; canEdit: boolean }) {
  const { title, course, class: cls, addedAt, dueDate } = work;
  return (
    <header className="flex flex-wrap items-center gap-4 md:flex-nowrap">
      <span className="bg-primary text-primary-foreground grid size-11 shrink-0 place-items-center self-start rounded-full text-[1.0625rem] font-[650] md:size-14 md:self-center md:text-xl [&_svg]:size-5.5">
        {cls?.number ? (
          <span>
            <span className="sr-only">Class </span>
            {cls.number}
          </span>
        ) : (
          <ClipboardList aria-hidden />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
          {title}
        </h1>
        <Parts className="text-muted-foreground mt-0.5 text-[0.9375rem]">
          {course.title}
          {dueDate
            ? `${dueDate > new Date() ? "Due" : "Was due"} ${onDay(dueDate)}`
            : capital(dayName(addedAt))}
        </Parts>
      </div>
      {canEdit && (
        <Button
          asChild
          variant="secondary"
          className="max-md:h-11 max-md:w-full"
        >
          <Link href={editWorkHref(work.id)}>
            <Pencil />
            Edit
          </Link>
        </Button>
      )}
    </header>
  );
}

function Task({
  work: { details, detailsJson, link },
}: {
  work: StaffWorkPage;
}) {
  return (
    <div data-slot="brief" className="max-w-[51.5rem]">
      {details || detailsJson ? (
        <ContentPreview content={details ?? ""} jsonContent={detailsJson} />
      ) : (
        <p className="text-muted-foreground">
          This assignment has no written text.
        </p>
      )}
      {link && (
        <Button asChild variant="secondary" className="mt-5">
          <a href={link} target="_blank" rel="noopener noreferrer">
            <ExternalLink />
            Open the link
          </a>
        </Button>
      )}
    </div>
  );
}
