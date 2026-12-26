import Link from "next/link";
import { Sparkles, Video } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import type { Holiday, ScheduleItem } from "./items";
import { factsOf, hrefOf, timeWords, titleOf } from "./items";

export function AgendaRow({
  item,
  showCourse,
  hasTimes,
  join,
  onEdit,
}: {
  item: ScheduleItem;
  showCourse: boolean;
  /** Room for the time, once a row of the list has one. */
  hasTimes: boolean;
  /** The class runs now. Only the first one gets the filled button. */
  join: "first" | "another" | null;
  onEdit: (holiday: Holiday) => void;
}) {
  const times = timeWords(item);
  const title = titleOf(item);
  const facts = factsOf(item, showCourse);
  const phoneFacts = factsOf(item, false);
  const href = hrefOf(item);
  const isHoliday = item.kind === "holiday";
  return (
    <li className="grid min-w-0 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 md:flex md:gap-3.5 md:py-3.25">
      {hasTimes && (
        <p
          className={cn(
            "text-sm leading-[1.35] max-md:col-start-2 max-md:row-start-2 max-md:flex max-md:gap-1.5 md:w-21.5 md:shrink-0",
            !times && "max-md:hidden",
          )}
        >
          {times && (
            <>
              <b
                className={cn(
                  "block font-semibold",
                  isHoliday && "text-muted-foreground font-normal",
                )}
              >
                {times[0]}
              </b>
              <span className="text-muted-foreground md:block md:text-[0.8125rem]">
                {times[1]}
              </span>
            </>
          )}
        </p>
      )}
      <span className="max-md:col-start-1 max-md:row-span-2 max-md:row-start-1 max-md:self-start">
        {isHoliday ? (
          <RowMark className="size-11">
            <Sparkles aria-hidden />
          </RowMark>
        ) : (
          <SubjectLogo course={item.course.title} />
        )}
      </span>
      <div className="min-w-0 max-md:col-start-2 max-md:row-start-1 md:flex-1">
        <p
          className={cn(
            "text-item line-clamp-2",
            isHoliday && "text-muted-foreground",
          )}
        >
          {href ? (
            <Link href={href} className="underline-offset-4 hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </p>
        {/* The logo names the course, and a phone has no room for both. */}
        {phoneFacts.length > 0 && (
          <Parts className="text-muted-foreground text-small md:hidden">
            {phoneFacts}
          </Parts>
        )}
        {facts.length > 0 && (
          <Parts className="text-muted-foreground text-small max-md:hidden">
            {facts}
          </Parts>
        )}
      </div>
      <RowButton item={item} join={join} onEdit={onEdit} title={title} />
    </li>
  );
}

function RowButton({
  item,
  join,
  title,
  onEdit,
}: {
  item: ScheduleItem;
  join: "first" | "another" | null;
  title: string;
  onEdit: (holiday: Holiday) => void;
}) {
  const place =
    "max-md:col-start-3 max-md:row-span-2 max-md:row-start-1 max-md:h-9 max-md:px-4";
  if (item.kind === "holiday") {
    if (!item.canEdit) return null;
    return (
      <Button
        variant="secondary"
        className={place}
        onClick={() => onEdit(item)}
        aria-label={`Change ${title}`}
      >
        Change
      </Button>
    );
  }
  const href = hrefOf(item);
  const words =
    item.kind === "due"
      ? "Open"
      : join
        ? "Join class"
        : item.hasVideo
          ? "Watch"
          : null;
  if (!words || !href) return null;
  return (
    <Button
      asChild
      variant={join === "first" ? "default" : "secondary"}
      className={place}
    >
      <Link href={href} aria-label={`${words}: ${title}`}>
        {join && <Video aria-hidden />}
        {words}
      </Link>
    </Button>
  );
}
