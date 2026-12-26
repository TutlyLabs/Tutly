"use client";

import { useEffect, useRef } from "react";

import { LoadError } from "@tutly/ui/empty-state";
import { cn } from "@tutly/utils";

import type { useNotices } from "./use-notices";
import { NoticeRow } from "./NoticeRow";
import { groupNotices } from "./words";

/** Loads the next page when the end comes near. */
function More({ onReach }: { onReach: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const reach = useRef(onReach);
  useEffect(() => {
    reach.current = onReach;
  });
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && reach.current(),
      { rootMargin: "400px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className="h-px" />;
}

export function NoticeSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-busy className="space-y-5 py-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <span className="bg-panel dark:bg-track size-10 shrink-0 rounded-full" />
          <span className="flex-1 space-y-2">
            <span className="bg-panel dark:bg-track block h-4 w-3/5 rounded-md" />
            <span className="bg-panel dark:bg-track block h-3.5 w-2/5 rounded-md" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function NoticeList({
  notices,
  inPanel,
  empty,
  onOpen,
}: {
  notices: ReturnType<typeof useNotices>;
  inPanel?: boolean;
  empty: React.ReactNode;
  onOpen?: () => void;
}) {
  const { items, isLoading, isError, retry, hasMore, loadMore, markSeen } =
    notices;
  if (isLoading) return <NoticeSkeleton rows={inPanel ? 4 : 6} />;
  if (isError) return <LoadError onRetry={retry} className="my-3" />;
  if (items.length === 0) return empty;

  const courses = new Set(items.flatMap(({ course }) => course?.id ?? []));
  return (
    <>
      {groupNotices(items).map(([title, group]) => (
        <section key={title} className={inPanel ? "mt-3.5" : "mt-9 first:mt-6"}>
          <h2
            className={cn(
              inPanel
                ? "text-muted-foreground mb-0.5 text-[0.84375rem] font-medium"
                : "text-section mb-1",
            )}
          >
            {title}
          </h2>
          <ul className={cn(!inPanel && "divide-line divide-y")}>
            {group.map((notice) => (
              <NoticeRow
                key={notice.ids[notice.ids.length - 1]}
                notice={notice}
                showCourse={courses.size > 1}
                inPanel={inPanel}
                onSeen={markSeen}
                onOpen={onOpen}
              />
            ))}
          </ul>
        </section>
      ))}
      {hasMore && <More key={items.length} onReach={loadMore} />}
    </>
  );
}
