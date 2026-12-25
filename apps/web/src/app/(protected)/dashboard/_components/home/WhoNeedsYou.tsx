import { useState } from "react";
import { Check } from "lucide-react";

import { MessageButton } from "@/components/learn/MessageButton";
import { SubTabs } from "@/components/teach/SubTabs";
import type { Need, NeedReason } from "@/lib/needs";
import { reasonDetail, reasonLabel } from "@/lib/needs";
import { api } from "@/trpc/react";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { LastClasses } from "@tutly/ui/last-classes";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, RowMark, Rows } from "@tutly/ui/row";

import { RowsSkeleton } from "../../../courses/_components/student/CourseSkeleton";

const FIRST = 5;
const REASONS_SHOWN = 2;

const FILTERS = [
  { name: "all", label: "All", kind: null },
  { name: "missed", label: "Missed 3 or more", kind: "MISSED" },
  { name: "stopped", label: "Stopped handing in", kind: "STOPPED" },
  { name: "stuck", label: "Stuck", kind: "STUCK" },
] as const satisfies {
  name: string;
  label: string;
  kind: NeedReason["kind"] | null;
}[];

type Filter = (typeof FILTERS)[number]["name"];

export function WhoNeedsYou({ courseId }: { courseId: string }) {
  const { data, isError, refetch } = api.home.needs.useQuery({ courseId });
  const [filter, setFilter] = useState<Filter>("all");
  const [all, setAll] = useState(false);
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <RowsSkeleton rows={FIRST} />
    );
  }
  const { counts, items } = data;
  const tabs = FILTERS.filter(
    ({ name }) => name === "all" || counts[name] > 0,
  ).map(({ name, label }) => ({ name, label, count: counts[name] }));
  const kind = FILTERS.find(({ name }) => name === filter)!.kind;
  const shown = items.filter(
    ({ reasons }) => !kind || reasons.some((reason) => reason.kind === kind),
  );
  return (
    <section>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-section">Who needs you</h2>
        {tabs.length > 1 && (
          <SubTabs
            label="Reason"
            tabs={tabs}
            value={filter}
            onChange={(name) => {
              setFilter(name);
              setAll(false);
            }}
          />
        )}
      </div>
      <Rows>
        {shown.slice(0, all ? undefined : FIRST).map((need) => (
          <NeedRow key={need.person.id} need={need} />
        ))}
        {items.length === 0 && (
          <Row
            lead={
              <RowMark>
                <Check aria-hidden />
              </RowMark>
            }
            title="Nobody right now"
            facts="Students who miss classes or stop handing in show up here"
          />
        )}
      </Rows>
      {!all && shown.length > FIRST && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setAll(true)}
        >
          Show all {shown.length}
        </Button>
      )}
    </section>
  );
}

function NeedRow({ need: { person, reasons, last } }: { need: Need }) {
  return (
    <li className="grid grid-cols-[2.625rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 md:flex">
      <PersonAvatar accountId={person.id} src={person.image} size={42} />
      <p className="min-w-0 md:flex-1">
        <span className="text-item block truncate">{person.name}</span>
        <span className="text-muted-foreground text-small line-clamp-2">
          {reasonDetail(reasons[0]!)}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 max-md:col-span-2 max-md:col-start-2 max-md:row-start-2 md:flex-nowrap">
        <span className="flex flex-wrap gap-1.5 md:max-w-50 md:justify-end">
          {reasons.slice(0, REASONS_SHOWN).map((reason) => (
            <Badge key={reason.kind} variant="secondary">
              {reasonLabel(reason)}
            </Badge>
          ))}
        </span>
        <LastClasses visits={last} className="md:w-31.5 md:justify-end" />
      </div>
      <div className="max-md:col-start-3 max-md:row-start-1">
        <MessageButton userId={person.id} name={person.name} />
      </div>
    </li>
  );
}
