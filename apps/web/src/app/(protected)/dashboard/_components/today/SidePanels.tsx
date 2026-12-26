import { RunningPanel, StartPanel } from "@/components/focus/HomeFocus";
import { MessageButton } from "@/components/learn/MessageButton";
import { PanelLink } from "@/components/learn/PanelLink";
import { TRACKERS } from "@/lib/planner/hrefs";
import type { Tracked } from "@/lib/planner/trackers";
import { isEnded } from "@/lib/planner/trackers";
import type { CourseWork } from "@/lib/planner/types";
import { api } from "@/trpc/react";
import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Progress } from "@tutly/ui/progress";

import { ThisWeek } from "../home/StudentPanels";

const SHOWN = 3;

export function SidePanels({
  work,
  tracked,
}: {
  work: CourseWork | undefined;
  tracked: readonly Tracked[];
}) {
  const { data: menu } = api.menu.student.useQuery(undefined, {
    staleTime: 60_000,
  });
  // What has a number a day stands in the list of the day already.
  const lists = tracked.filter(
    (item) => item.tracker.kind === "LIST" && !isEnded(item),
  );
  return (
    <aside className="flex flex-col gap-4 max-lg:mt-7">
      <RunningPanel />
      <ThisWeek
        explain={work?.isNew ?? false}
        codes={menu?.usesCode ?? false}
        hasCourse={menu?.hasCourse}
      />
      <StartPanel />
      {lists.length > 0 ? (
        <ListsPanel lists={lists.slice(0, SHOWN)} />
      ) : (
        work?.mentor && <MentorPanel mentor={work.mentor} />
      )}
    </aside>
  );
}

function ListsPanel({ lists }: { lists: readonly Tracked[] }) {
  return (
    <Panel title={<PanelLink href={TRACKERS}>Trackers</PanelLink>}>
      <ul className="flex flex-col gap-3.5 pt-1 pb-1.5">
        {lists.map(({ done, tracker: { id, title, items } }) => (
          <li key={id}>
            <p className="text-small mb-1.75 flex justify-between gap-3">
              <span className="text-muted-foreground truncate">{title}</span>
              <b className="shrink-0 font-semibold">
                {done} of {items.length}
              </b>
            </p>
            <Progress value={done} max={items.length} label={title} />
          </li>
        ))}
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
