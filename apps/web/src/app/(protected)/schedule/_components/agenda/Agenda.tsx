"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";

import { AgendaDay } from "@/components/learn/AgendaDay";
import { useNow } from "@/hooks/use-now";
import type { CalendarEntry } from "@/lib/calendar-file";
import { calendarDataUrl } from "@/lib/calendar-file";
import { getPreviewUrl } from "@/lib/constants";
import { byDay } from "@/lib/days";
import { isNative } from "@/lib/native";
import { saveDataUrl } from "@/lib/native-files";
import { fullDate } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";
import type { DayKey } from "@tutly/utils/engagement";
import { startOfDay } from "@tutly/utils/engagement";

import type { Holiday, ScheduleItem } from "./items";
import { AgendaRow } from "./AgendaRow";
import { canJoin, hrefOf, timeWords, titleOf } from "./items";

const SHOWN = 20;

interface AgendaProps {
  items: ScheduleItem[];
  showCourse: boolean;
  onEdit: (holiday: Holiday) => void;
}

function AgendaRows({
  shown,
  now,
  items,
  ...rest
}: AgendaProps & { shown: ScheduleItem[]; now: Date }) {
  const first = items.find((item) => canJoin(item, now));
  const hasTimes = items.some((item) => timeWords(item) !== null);
  return shown.map((item) => (
    <AgendaRow
      key={`${item.kind} ${item.id}`}
      {...{ item, hasTimes, ...rest }}
      join={item === first ? "first" : canJoin(item, now) ? "another" : null}
    />
  ));
}

/** Everything ahead, day by day. */
export function ComingUp({
  from,
  onAddHoliday,
  ...props
}: AgendaProps & {
  from: Date;
  /** Only for those who may. */
  onAddHoliday?: () => void;
}) {
  const [isLong, setLong] = useState(false);
  const { items } = props;
  const now = useNow();
  const shown = isLong ? items : items.slice(0, SHOWN);
  const hidden = items.length - shown.length;
  return (
    <Section
      title="Coming up"
      className="mt-7"
      aside={
        <span className="flex gap-5">
          {onAddHoliday && (
            <SectionAction onClick={onAddHoliday}>Add a holiday</SectionAction>
          )}
          {items.length > 0 && (
            <SectionAction onClick={() => void saveCalendar(items)}>
              Add to calendar
            </SectionAction>
          )}
        </span>
      }
    >
      {items.length === 0 ? (
        <Rows>
          <Row
            lead={
              <RowMark>
                <CalendarDays aria-hidden />
              </RowMark>
            }
            title="Nothing planned"
            facts="Live classes and dates show here first."
          />
        </Rows>
      ) : (
        <ol className="divide-line divide-y">
          {/* What runs already belongs to today. */}
          {byDay(shown, ({ start }) => (start < from ? from : start)).map(
            ({ day, items }) => (
              <AgendaDay key={day.toISOString()} day={day}>
                <AgendaRows {...props} shown={items} now={now} />
              </AgendaDay>
            ),
          )}
        </ol>
      )}
      {hidden > 0 && (
        <Button
          variant="secondary"
          className="mt-4"
          onClick={() => setLong(true)}
        >
          Show {hidden} more
        </Button>
      )}
    </Section>
  );
}

/** One day alone, also a past one. */
export function OneDay({
  day,
  onBack,
  ...props
}: AgendaProps & { day: DayKey; onBack: () => void }) {
  const now = useNow();
  return (
    <Section
      title={fullDate(startOfDay(day))}
      className="mt-7"
      aside={<SectionAction onClick={onBack}>Show what is next</SectionAction>}
    >
      {props.items.length > 0 ? (
        <Rows>
          <AgendaRows {...props} shown={props.items} now={now} />
        </Rows>
      ) : (
        <p className="text-muted-foreground py-3">Nothing on this day.</p>
      )}
    </Section>
  );
}

const toEntry = (item: ScheduleItem): CalendarEntry => {
  const href = hrefOf(item);
  const title = titleOf(item);
  return {
    id: `${item.kind}-${item.id}@tutly`,
    title: item.kind === "due" ? `Due: ${title}` : title,
    start: item.start,
    end: item.kind === "due" ? null : item.end,
    wholeDays: item.kind === "holiday",
    text:
      item.kind === "holiday" ? (item.note ?? undefined) : item.course.title,
    url: href ? new URL(href, getPreviewUrl()).href : undefined,
  };
};

async function saveCalendar(items: ScheduleItem[]) {
  try {
    await saveDataUrl(
      calendarDataUrl(items.map(toEntry)),
      "tutly-schedule.ics",
    );
    if (isNative()) return;
    toast.done("Calendar file saved", {
      detail: "Open it to add the dates to your calendar.",
    });
  } catch (error) {
    // Closing the share sheet of a phone ends up here as well.
    if (!isNative()) toast.failed("save the calendar file", error);
  }
}
