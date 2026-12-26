"use client";

import type { InstructorRight, ModuleName } from "@tutly/auth/modules";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Switch } from "@tutly/ui/switch";

import { useSwitch } from "./use-switch";

/** Where nothing can be chosen, a word says how it is. */
const RIGHTS: {
  title: string;
  text?: string;
  mentors: "Always" | "No";
  instructors: "Always" | InstructorRight;
}[] = [
  {
    title: "Mark hand-ins",
    text: "Mentors only for their group",
    mentors: "Always",
    instructors: "Always",
  },
  { title: "Take attendance", mentors: "No", instructors: "Always" },
  {
    title: "Add people to a course",
    text: "Students and mentors",
    mentors: "No",
    instructors: "instructors_add_people",
  },
  {
    title: "Write a college notice",
    text: "To everybody, not only the own course",
    mentors: "No",
    instructors: "instructors_write_notices",
  },
  {
    title: "Make a course",
    mentors: "No",
    instructors: "instructors_make_courses",
  },
];

const GRID =
  "grid grid-cols-[minmax(0,1fr)_4.25rem_5.25rem] items-center gap-3 md:grid-cols-[minmax(0,1fr)_8rem_8rem]";

export function Rights({ modules }: { modules: Record<ModuleName, boolean> }) {
  const change = useSwitch();
  return (
    <Section title="Who may do what" className="mt-7 max-w-205">
      <p className="text-muted-foreground -mt-1.5 mb-4">
        You may always do all of this.
      </p>
      <div
        aria-hidden
        className={`${GRID} text-muted-foreground border-line border-b pb-2 text-[0.8125rem]`}
      >
        <span />
        <span>Mentors</span>
        <span>Instructors</span>
      </div>
      <Rows>
        {RIGHTS.map(({ title, text, mentors, instructors }) => (
          <li key={title} className={`${GRID} py-3.25`}>
            <div className="min-w-0">
              <p className="text-item">{title}</p>
              {text && (
                <p className="text-muted-foreground text-small">{text}</p>
              )}
            </div>
            <p className="text-muted-foreground text-small">
              <span className="sr-only">Mentors: </span>
              {mentors}
            </p>
            {instructors === "Always" ? (
              <p className="text-muted-foreground text-small">
                <span className="sr-only">Instructors: </span>
                Always
              </p>
            ) : (
              <Switch
                aria-label={`Instructors: ${title}`}
                checked={modules[instructors]}
                onCheckedChange={(isOn) => change(instructors, isOn)}
              />
            )}
          </li>
        ))}
      </Rows>
    </Section>
  );
}
