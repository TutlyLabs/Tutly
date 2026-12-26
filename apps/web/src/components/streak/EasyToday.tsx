"use client";

import Link from "next/link";
import { CircleDashed, Play } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { RowMark } from "@tutly/ui/row";
import { classTitle } from "@tutly/utils/titles";

interface EasyThing {
  mark: React.ReactNode;
  title: string;
  detail: string;
  action: "Watch" | "Start" | "Continue";
  href: string;
}

/**
 * The shortest thing that makes today count: a class, else an assignment. Only
 * what counts at once, so neither a video on YouTube nor a live class.
 */
export function useEasyThing(): { thing: EasyThing | null; codes: boolean } {
  const { data } = api.home.student.useQuery();
  const codes = data?.usesCode ?? false;
  if (!data?.course) return { thing: null, codes };

  const next = data.watch.find((item) => item.countsForDay);
  if (next) {
    const thing = {
      mark: next.number ?? <Play aria-hidden />,
      title: classTitle(next.title),
      detail: capital(dayName(next.heldAt)),
      action: "Watch" as const,
      href: classHref(data.course.id, next.id),
    };
    return { thing, codes };
  }
  const work = data.todo[0];
  if (!work) return { thing: null, codes };
  const thing = {
    mark: <CircleDashed aria-hidden />,
    title: work.title,
    detail: work.hasStarted ? "Started" : "Not started",
    action: work.hasStarted ? ("Continue" as const) : ("Start" as const),
    href: `/assignments/detail?id=${work.id}`,
  };
  return { thing, codes };
}

export function EasyToday({
  thing,
  onLeave,
}: {
  thing: EasyThing;
  onLeave: () => void;
}) {
  return (
    <div className="bg-panel rounded-box mt-4 flex items-center gap-3 p-3">
      <RowMark className="bg-track size-9.5">{thing.mark}</RowMark>
      <p className="min-w-0 flex-1 leading-[1.35]">
        <b className="block truncate font-semibold">{thing.title}</b>
        <span className="text-muted-foreground text-small">{thing.detail}</span>
      </p>
      <Button asChild className="h-9 px-4">
        <Link href={thing.href} onClick={onLeave}>
          {thing.action === "Watch" && <Play className="fill-current" />}
          {thing.action}
        </Link>
      </Button>
    </div>
  );
}
