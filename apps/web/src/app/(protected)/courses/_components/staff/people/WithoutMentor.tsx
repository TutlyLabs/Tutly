import { useId, useState } from "react";

import { ChoiceRow } from "@/components/teach/ChoiceRow";
import { Chosen, CHOSEN_GRID } from "@/components/teach/Chosen";
import { useRefresh } from "@/hooks/use-refresh";
import { plural } from "@/lib/plural";
import { splitEvenly } from "@/lib/split-evenly";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Facts } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Rows } from "@tutly/ui/row";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import type { CoursePage } from "../StaffCourse";
import type { Student } from "./PeoplePage";

/** Everybody is chosen at first: most of the time all of them need one. */
export function WithoutMentor({
  course: { id: courseId, mentorList },
  students,
  total,
  onAddMentor,
}: {
  course: CoursePage;
  students: Student[];
  total: number;
  onAddMentor?: () => void;
}) {
  const id = useId();
  const refresh = useRefresh();
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set());
  const [isSplit, setSplit] = useState(true);
  const [one, setOne] = useState(mentorList[0]?.person.username);
  const chosen = students.flatMap(({ person: { username } }) =>
    leftOut.has(username) ? [] : [username],
  );
  const isEven = isSplit && mentorList.length > 1;
  const groups = isEven
    ? splitEvenly(
        chosen,
        mentorList.map(({ person, students: count }) => ({
          username: person.username,
          students: count,
        })),
      )
    : one
      ? [{ mentorUsername: one, usernames: chosen }]
      : [];
  const newOnes = new Map(
    groups.map((group) => [group.mentorUsername, group.usernames.length]),
  );

  const give = api.staffCourses.giveMentors.useMutation({
    onSuccess: refresh,
    onError: (error) => toast.failed("give them a mentor", error),
  });
  const start = () =>
    give.mutate(
      {
        courseId,
        groups: groups.filter((group) => group.usernames.length > 0),
      },
      {
        onSuccess: ({ changed }) =>
          toast.done(
            changed === 1
              ? "1 student has a mentor now"
              : `${changed} students have a mentor now`,
            {
              undo: () =>
                give.mutate({
                  courseId,
                  groups: [{ mentorUsername: null, usernames: chosen }],
                }),
            },
          ),
      },
    );

  return (
    <div className={CHOSEN_GRID}>
      <div>
        <Rows>
          {students.map(
            ({ person: { id: personId, username, name, image } }) => (
              <ChoiceRow
                key={personId}
                title={name}
                detail={username}
                lead={
                  <PersonAvatar accountId={personId} src={image} size={40} />
                }
                checked={!leftOut.has(username)}
                onChange={(on) =>
                  setLeftOut((before) => {
                    const next = new Set(before);
                    if (on) next.delete(username);
                    else next.add(username);
                    return next;
                  })
                }
              />
            ),
          )}
        </Rows>
        {total > students.length && (
          <p className="text-muted-foreground text-small pt-4">
            These are the first {students.length} of {total}. The others follow
            when these have a mentor.
          </p>
        )}
      </div>
      <Chosen
        count={chosen.length}
        nothing="Choose students"
        action="Give a mentor"
      >
        {mentorList.length === 0 ? (
          <>
            <p className="text-muted-foreground text-[0.90625rem]">
              This course has no mentor yet.
            </p>
            {onAddMentor && (
              <Button className="mt-3 w-full" onClick={onAddMentor}>
                Add a mentor
              </Button>
            )}
          </>
        ) : (
          <>
            {mentorList.length > 1 && (
              <div className="flex min-h-11 items-center justify-between gap-3">
                <label
                  htmlFor={id}
                  className="flex-1 cursor-pointer py-2 text-[0.90625rem] font-semibold"
                >
                  Split evenly
                </label>
                <Switch id={id} checked={isSplit} onCheckedChange={setSplit} />
              </div>
            )}
            {isEven ? (
              <Facts
                items={mentorList.map(({ person, students: count }) => ({
                  name: person.name,
                  value: `${count} + ${newOnes.get(person.username) ?? 0}`,
                }))}
              />
            ) : (
              <Select value={one} onValueChange={setOne}>
                <SelectTrigger aria-label="Mentor" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {mentorList.map(({ person, students: count }) => (
                    <SelectItem key={person.id} value={person.username}>
                      {person.name}, {plural(count, "student")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button
              className="mt-3 w-full"
              disabled={chosen.length === 0 || give.isPending}
              onClick={start}
            >
              {chosen.length > 0
                ? `Give ${chosen.length} a mentor`
                : "Choose students"}
            </Button>
          </>
        )}
      </Chosen>
    </div>
  );
}
