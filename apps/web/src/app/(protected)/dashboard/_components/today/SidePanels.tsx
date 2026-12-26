import { MessageButton } from "@/components/learn/MessageButton";
import { PanelLink } from "@/components/learn/PanelLink";
import { TRACKERS } from "@/lib/planner/hrefs";
import { useNow } from "@/lib/planner/use-now";
import type { Tracked } from "@/lib/planner/trackers";
import { goalOf, isEnded } from "@/lib/planner/trackers";
import type { CourseWork } from "@/lib/planner/types";
import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Progress } from "@tutly/ui/progress";
import { dayKeyOf } from "@tutly/utils/engagement";

import { ThisWeek } from "../home/StudentPanels";

const SHOWN = 3;

export function SidePanels({
  work,
  tracked,
}: {
  work: CourseWork | undefined;
  tracked: readonly Tracked[];
}) {
  const running = tracked.filter((item) => !isEnded(item));
  return (
    <aside className="flex flex-col gap-4 max-lg:mt-7">
      <ThisWeek explain={work?.isNew ?? false} />
      {running.length > 0 ? (
        <TrackersPanel tracked={running.slice(0, SHOWN)} />
      ) : (
        work?.mentor && <MentorPanel mentor={work.mentor} />
      )}
    </aside>
  );
}

function TrackersPanel({ tracked }: { tracked: readonly Tracked[] }) {
  const today = dayKeyOf(useNow());
  return (
    <Panel title={<PanelLink href={TRACKERS}>Trackers</PanelLink>}>
      <ul className="flex flex-col gap-3.5 pt-1 pb-1.5">
        {tracked.map((item) => {
          const { id, title, kind, items, unit } = item.tracker;
          const [value, max] =
            kind === "LIST"
              ? [item.done, items.length]
              : [item.days.get(today) ?? 0, goalOf(item.tracker) ?? 1];
          return (
            <li key={id}>
              <p className="text-small mb-1.75 flex justify-between gap-3">
                <span className="text-muted-foreground truncate">{title}</span>
                <b className="shrink-0 font-semibold">
                  {kind === "DAILY"
                    ? value > 0
                      ? "Done today"
                      : "Open today"
                    : `${value} of ${max}${kind === "AMOUNT" ? ` ${unit === "minutes" ? "min" : unit}` : ""}`}
                </b>
              </p>
              <Progress value={value} max={max} label={title} />
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function MentorPanel({
  mentor: { id, name, image },
}: {
  mentor: NonNullable<CourseWork["mentor"]>;
}) {
  return (
    <Panel className="flex items-center gap-3">
      <PersonAvatar accountId={id} src={image} size={40} />
      <p className="min-w-0 flex-1 leading-[1.35]">
        <b className="block truncate font-semibold">{name}</b>
        <span className="text-muted-foreground text-[0.84375rem]">
          Your mentor
        </span>
      </p>
      <MessageButton userId={id} name={name} />
    </Panel>
  );
}
