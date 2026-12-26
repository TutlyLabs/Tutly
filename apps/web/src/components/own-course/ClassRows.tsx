import { useState } from "react";
import Link from "next/link";
import { Play } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import { Ring } from "@/components/plan/Tick";
import { lengthWords, secondWords } from "@/lib/own-course/words";
import type { RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { Progress } from "@tutly/ui/progress";
import { RowMark, Rows } from "@tutly/ui/row";

export type OwnCoursePage = RouterOutputs["ownCourses"]["get"];
export type OwnClass = OwnCoursePage["classes"][number];

const LINK =
  "rounded-md after:absolute after:inset-0 after:rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2";
const LENGTH = "text-muted-foreground text-small shrink-0 tabular-nums";

/** Some rows, and a button for all of them. */
export function Some<T>({
  items,
  most,
  children,
}: {
  items: readonly T[];
  most: number;
  children: (item: T, index: number) => React.ReactNode;
}) {
  const [showsAll, setShowsAll] = useState(false);
  const isCut = !showsAll && items.length > most;
  return (
    <>
      <Rows>{(isCut ? items.slice(0, most) : items).map(children)}</Rows>
      {isCut && (
        <Button
          type="button"
          variant="secondary"
          className="mt-3 w-full"
          onClick={() => setShowsAll(true)}
        >
          Show all {items.length}
        </Button>
      )}
    </>
  );
}

/** The class to go on with. */
export function NextClassRow({
  courseId,
  item: { id, number, title, lengthSec, resumeAtSec, percent },
}: {
  courseId: string;
  item: OwnClass;
}) {
  const place =
    resumeAtSec !== null &&
    `Stopped at ${secondWords(resumeAtSec)}${lengthSec ? ` of ${secondWords(lengthSec)}` : ""}`;
  return (
    <li className="relative flex items-center gap-3 py-3 md:gap-3.5">
      <RowMark className="bg-foreground text-background">
        <Play className="fill-current" aria-hidden />
      </RowMark>
      <div className="min-w-0 flex-1">
        <Link href={classHref(courseId, id)} className={`text-item ${LINK}`}>
          {title}
        </Link>
        <Parts className="text-muted-foreground text-small">
          {[`Class ${number}`, place]}
        </Parts>
        {percent !== null && resumeAtSec !== null && (
          <Progress
            value={percent}
            max={100}
            label={title}
            className="mt-1.5 max-w-58"
          />
        )}
      </div>
      {place === false && lengthSec !== null && (
        <span className={LENGTH}>{lengthWords(lengthSec)}</span>
      )}
    </li>
  );
}

export function OwnClassRow({
  courseId,
  item: { id, number, title, lengthSec, doneAt },
}: {
  courseId: string;
  item: OwnClass;
}) {
  return (
    <li className="relative flex items-center gap-3 py-2 md:gap-3.5">
      {doneAt ? (
        <span className="grid size-10 shrink-0 place-items-center">
          <Ring isOn className="size-5.5" />
        </span>
      ) : (
        <RowMark>{number}</RowMark>
      )}
      <Link
        href={classHref(courseId, id)}
        className={`text-item min-w-0 flex-1 ${LINK} ${
          doneAt ? "text-muted-foreground font-medium" : ""
        }`}
      >
        <span className="line-clamp-2">{title}</span>
        {doneAt && <span className="sr-only">, done</span>}
      </Link>
      {lengthSec !== null && (
        <span className={LENGTH}>{lengthWords(lengthSec)}</span>
      )}
    </li>
  );
}
