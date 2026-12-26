import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import { cn } from "@tutly/utils";
import { classTitle, folderTitle } from "@tutly/utils/titles";

interface ListedClass {
  id: string;
  title: string;
  number: number | null;
  folder: { id: string; title: string } | null;
}

/** The folder of this class with a way to all the others. */
export function ClassList<T extends ListedClass>({
  courseId,
  classId,
  classes,
  factsOf,
  all,
}: {
  courseId: string;
  classId: string;
  /** In teaching order. */
  classes: T[];
  /** Below a class without a number. */
  factsOf: (item: T) => string;
  /** "All 52 classes" */
  all: string;
}) {
  const current = classes.find((item) => item.id === classId);
  const folder = current?.folder ?? null;
  const list = classes.filter((item) => item.folder?.id === folder?.id);
  return (
    <>
      <h2 className="mb-2 text-[1.1875rem] leading-tight font-[650] tracking-[-0.025em]">
        {folder ? folderTitle(folder.title) : "Classes"}
      </h2>
      <ol className="mb-3">
        {list.map((item) => {
          const isCurrent = item.id === classId;
          return (
            <li key={item.id}>
              <Link
                href={classHref(courseId, item.id)}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "-mx-2 grid grid-cols-[1.625rem_minmax(0,1fr)] gap-x-2.5 rounded-[10px] px-2.5 py-2.25 leading-[1.35]",
                  isCurrent
                    ? "bg-raised dark:bg-track"
                    : "hover:bg-(--ghost-hover)",
                )}
              >
                <span className="text-muted-foreground font-semibold">
                  {item.number}
                </span>
                <span className="font-[550]">{classTitle(item.title)}</span>
                {item.number === null && (
                  <span className="text-muted-foreground col-start-2 text-[0.8125rem]">
                    {factsOf(item)}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
      <Link
        href={`/courses/detail?id=${courseId}`}
        className="text-muted-foreground text-small hover:text-foreground mt-auto inline-flex items-center gap-1 font-medium"
      >
        {all}
        <ChevronRight className="size-4" aria-hidden />
      </Link>
    </>
  );
}
