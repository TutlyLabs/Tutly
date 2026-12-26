import { MessageButton } from "@/components/learn/MessageButton";
import type { CourseWork } from "@/lib/planner/types";
import { api } from "@/trpc/react";
import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";

import { ThisWeek } from "../home/StudentPanels";

export function SidePanels({ work }: { work: CourseWork | undefined }) {
  const { data: menu } = api.menu.student.useQuery(undefined, {
    staleTime: 60_000,
  });
  return (
    <aside className="flex flex-col gap-4 max-lg:mt-7">
      <ThisWeek
        explain={work?.isNew ?? false}
        codes={menu?.usesCode ?? false}
      />
      {work?.mentor && <MentorPanel mentor={work.mentor} />}
    </aside>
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
