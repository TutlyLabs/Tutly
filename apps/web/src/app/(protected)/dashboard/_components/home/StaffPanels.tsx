import Link from "next/link";
import { ChevronRight, Pencil } from "lucide-react";

import { PanelLink } from "@/components/learn/PanelLink";
import type { RouterOutputs } from "@/trpc/react";
import { Facts, Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";

import {
  reportHref,
  studentHref,
} from "../../../tutor/report/_components/hrefs";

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
      title={
        <PanelLink href={reportHref(students[0]!.courseId, "students")}>
          Students to look at
        </PanelLink>
      }
    >
      <ul>
        {students.map(({ person, courseId, reason }) => (
          <li key={`${person.id} ${courseId}`}>
            <Link
              href={studentHref(courseId, person.username)}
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

export function Unnamed({ count, href }: { count: number; href: string }) {
  if (count === 0) return null;
  return (
    <Link
      href={href}
      className="text-muted-foreground text-small hover:text-foreground flex items-center gap-2.25 rounded-lg px-5 py-1.5 transition-colors duration-150"
    >
      <Pencil className="size-4" aria-hidden />
      <span className="flex-1">
        {count === 1 ? "1 class has no name" : `${count} classes have no name`}
      </span>
      <ChevronRight className="size-4" aria-hidden />
    </Link>
  );
}
