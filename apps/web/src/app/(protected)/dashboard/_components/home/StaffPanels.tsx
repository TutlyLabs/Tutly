import Link from "next/link";

import { PanelLink } from "@/components/learn/PanelLink";
import type { RouterOutputs } from "@/trpc/react";
import { Facts, Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";

type People = RouterOutputs["home"]["people"];

export function ToMark({ mentors }: { mentors: People["mentors"] }) {
  const open = mentors.filter(({ toMark }) => toMark > 0);
  if (open.length === 0) return null;
  return (
    <Panel
      title={
        <PanelLink href="/tutor/assignments/submissions">To mark</PanelLink>
      }
    >
      <Facts
        items={open.map(({ person, toMark }) => ({
          name: person.name,
          value: toMark,
        }))}
      />
    </Panel>
  );
}

export function reasonWords(reason: People["lookAt"][number]["reason"]) {
  return reason.kind === "MISSED"
    ? `Missed ${reason.inARow} in a row`
    : "Stopped handing in";
}

export function LookAt({ students }: { students: People["lookAt"] }) {
  if (students.length === 0) return null;
  return (
    <Panel
      title={<PanelLink href="/tutor/glimpse">Students to look at</PanelLink>}
    >
      <ul>
        {students.map(({ person, courseId, reason }) => (
          <li key={`${person.id} ${courseId}`}>
            <Link
              href={`/tutor/statistics/detail?${new URLSearchParams({ id: courseId, student: person.username }).toString()}`}
              className="group flex items-center gap-3 rounded-lg py-1.75 leading-[1.35]"
            >
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={38}
              />
              <span className="min-w-0">
                <span className="block truncate font-semibold underline-offset-4 group-hover:underline">
                  {person.name}
                </span>
                <span className="text-muted-foreground block text-[0.84375rem]">
                  {reasonWords(reason)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
