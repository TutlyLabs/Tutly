"use client";

import Link from "next/link";
import { CircleDashed, Play } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { RowMark } from "@tutly/ui/row";
import { classTitle } from "@tutly/utils/titles";

/**
 * The shortest thing that makes today count: a class, else an assignment. Only
 * what counts at once, so neither a video on YouTube nor a live class.
 */
export function EasyToday({ onLeave }: { onLeave: () => void }) {
  const { data } = api.home.student.useQuery();
  const course = data?.course;
  if (!data || !course) return null;

  const next = data.watch.find((item) => item.countsForDay);
  const work = data.todo[0];
  const thing = next
    ? {
        mark: next.number ?? <Play aria-hidden />,
        title: classTitle(next.title),
        detail: capital(dayName(next.heldAt)),
        action: "Watch",
        href: classHref(course.id, next.id),
      }
    : work && {
        mark: <CircleDashed aria-hidden />,
        title: work.title,
        detail: work.hasStarted ? "Started" : "Not started",
        action: work.hasStarted ? "Continue" : "Start",
        href: `/assignments/detail?id=${work.id}`,
      };
  if (!thing) return null;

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
