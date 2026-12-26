"use client";

import { useState } from "react";
import { TreePalm } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { dayKeyOf, daysBetween } from "@tutly/utils/engagement";

import { daySpan } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { HolidayDialog } from "../../schedule/_components/agenda/HolidayDialog";
import { SettingsState } from "./SettingsState";

type Holiday = RouterOutputs["college"]["holidays"][number];

const lengthOf = ({ start, end }: Holiday) => {
  const days = daysBetween(dayKeyOf(start), dayKeyOf(end)) + 1;
  return days === 1 ? "1 day" : `${days} days`;
};

export function Holidays() {
  const holidays = api.college.holidays.useQuery();
  const [editing, setEditing] = useState<Holiday | "new" | null>(null);
  const [showsPast, setShowsPast] = useState(false);

  if (!holidays.data)
    return (
      <SettingsState
        isFailed={holidays.isError}
        onRetry={() => void holidays.refetch()}
      />
    );
  const today = dayKeyOf(new Date());
  const isOver = ({ end }: Holiday) => dayKeyOf(end) < today;
  const coming = holidays.data.filter((holiday) => !isOver(holiday));
  const past = holidays.data.filter(isOver).reverse();
  const listOf = (items: Holiday[]) => (
    <Rows>
      {items.map((holiday) => (
        <Row
          key={holiday.id}
          lead={
            <RowMark>
              <TreePalm />
            </RowMark>
          }
          title={holiday.title}
          facts={[daySpan(holiday.start, holiday.end), lengthOf(holiday)]}
        >
          {holiday.canEdit ? (
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Edit ${holiday.title}`}
              onClick={() => setEditing(holiday)}
            >
              Edit
            </Button>
          ) : (
            <span className="text-muted-foreground text-small shrink-0">
              Set by Tutly
            </span>
          )}
        </Row>
      ))}
    </Rows>
  );

  return (
    <div className="mt-7 max-w-205">
      {coming.length === 0 ? (
        <EmptyState
          thing="calendar"
          title="No holiday is coming"
          action={
            <Button onClick={() => setEditing("new")}>Add a holiday</Button>
          }
        >
          Streaks pause on these days, and everybody sees them in the schedule.
        </EmptyState>
      ) : (
        <Section
          title="Coming"
          className="mt-0"
          aside={
            <SectionAction onClick={() => setEditing("new")}>
              Add a holiday
            </SectionAction>
          }
        >
          <p className="text-muted-foreground -mt-1.5 mb-1.5">
            Streaks pause on these days, and everybody sees them in the
            schedule.
          </p>
          {listOf(coming)}
        </Section>
      )}
      {past.length > 0 &&
        (showsPast ? (
          <Section title="Over">{listOf(past)}</Section>
        ) : (
          <Button
            variant="secondary"
            className="mt-5"
            onClick={() => setShowsPast(true)}
          >
            Show the last ones
          </Button>
        ))}
      <HolidayDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
