"use client";

import { useState } from "react";
import { EllipsisVertical, Lock, Plus, Users } from "lucide-react";

import { PersonPicker } from "@/components/teach/PersonPicker";
import { plural } from "@/lib/plural";
import { capital, dayName, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Stepper } from "@tutly/ui/stepper";
import { Switch } from "@tutly/ui/switch";

import type { PaperInput, TestForm } from "./test-form";

type Student = RouterOutputs["papers"]["around"]["students"][number];
type Needs = PaperInput["needs"][string];

const MOST_EXTRA = 240;

const needsWords = ({ extraMinutes = 0, ignoreLeaving }: Needs) =>
  [
    extraMinutes > 0 && `${extraMinutes} minutes more`,
    ignoreLeaving &&
      (extraMinutes > 0 ? "window is not noted" : "Window is not noted"),
  ]
    .filter(Boolean)
    .join(", ");

function NeedsDialog({
  student,
  needs,
  minutes,
  onClose,
  onSave,
}: {
  student: Student;
  needs: Needs | undefined;
  /** What everybody else has. */
  minutes: number | null;
  onClose: () => void;
  onSave: (needs: Needs) => void;
}) {
  const [extra, setExtra] = useState(needs?.extraMinutes ?? 15);
  const [ignores, setIgnores] = useState(needs?.ignoreLeaving ?? false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{student.name}</DialogTitle>
          <DialogDescription>
            Only staff see this. {student.name} sees the own time, without a
            reason beside it.
          </DialogDescription>
        </DialogHeader>
        <div className="divide-line divide-y">
          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-item">More time</p>
              <p className="text-muted-foreground text-small">
                {minutes === null
                  ? "After it has closed for all others"
                  : `${minutes + extra} minutes altogether`}
              </p>
            </div>
            <Stepper
              label="More time"
              value={extra}
              min={0}
              max={MOST_EXTRA}
              step={5}
              unit="min"
              onChange={setExtra}
            />
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
            <span>
              <span className="text-item block">
                Leaving the window is not noted
              </span>
              <span className="text-muted-foreground text-small block">
                A screen reader can look like leaving the window
              </span>
            </span>
            <Switch checked={ignores} onCheckedChange={setIgnores} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() =>
              onSave({
                extraMinutes: extra || undefined,
                ignoreLeaving: ignores || undefined,
              })
            }
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Who writes, and who needs something else. */
export function ExtraStudents({
  form,
  course,
  students,
  onChange,
  onChangeTime,
}: {
  form: TestForm;
  course: string;
  students: Student[];
  onChange: (changes: Partial<TestForm>) => void;
  /** To the page with the times. */
  onChangeTime: () => void;
}) {
  const { minutes, opensAt, paper } = form;
  const { needs, only } = paper;
  const [chosen, setChosen] = useState<Student | null>(null);
  const invited = only
    ? students.filter(({ username }) => only.includes(username))
    : students;
  const special = invited.filter(({ username }) => needs[username]);
  const setNeeds = (username: string, next: Needs | undefined) => {
    const { [username]: _, ...others } = needs;
    const isSomething = next && (next.extraMinutes ?? next.ignoreLeaving);
    onChange({
      paper: {
        ...paper,
        needs: isSomething ? { ...others, [username]: next } : others,
      },
    });
  };
  const everybody = invited.length - special.length;
  const quiet = (words: string) => (
    <span className="text-muted-foreground text-small">{words}</span>
  );

  return (
    <>
      <Section
        title="Something else for"
        aside={special.length > 0 && quiet(plural(special.length, "student"))}
        className="mt-0"
      >
        {special.length > 0 && (
          <Rows className="mb-3">
            {special.map((student) => (
              <Row
                key={student.username}
                lead={
                  <PersonAvatar
                    accountId={student.id}
                    src={student.image}
                    size={36}
                  />
                }
                title={student.name}
                facts={student.username}
                below={
                  <p className="text-small md:hidden">
                    {needsWords(needs[student.username]!)}
                  </p>
                }
              >
                <p className="w-60 text-[0.9375rem] font-semibold max-md:hidden">
                  {needsWords(needs[student.username]!)}
                  {minutes !== null && needs[student.username]!.extraMinutes ? (
                    <span className="text-muted-foreground text-small block font-normal">
                      {minutes + needs[student.username]!.extraMinutes!} minutes
                    </span>
                  ) : null}
                </p>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`More for ${student.name}`}
                    className="text-muted-foreground hover:text-foreground -mr-2 grid h-10 w-8 cursor-pointer place-items-center rounded-full"
                  >
                    <EllipsisVertical className="size-4.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setChosen(student)}>
                      Change
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setNeeds(student.username, undefined)}
                    >
                      Like everybody else
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </Row>
            ))}
          </Rows>
        )}
        <PersonPicker
          people={invited}
          onPick={(username) =>
            setChosen(
              invited.find((student) => student.username === username) ?? null,
            )
          }
        >
          <Button variant="secondary" className="w-full">
            <Plus />
            Choose a student
          </Button>
        </PersonPicker>
        <p className="text-muted-foreground text-small mt-3.5 flex items-start gap-2">
          <Lock aria-hidden className="mt-0.75 size-3.75 shrink-0" />
          Only staff see this. The student sees the own time, without a reason
          beside it.
        </p>
      </Section>
      <Section
        title={special.length > 0 ? "Everybody else" : "Everybody"}
        aside={quiet(plural(everybody, "student"))}
      >
        <Rows>
          <Row
            lead={
              <RowMark>
                <Users />
              </RowMark>
            }
            title={
              only
                ? `Only ${plural(only.length, "student")} of ${course}`
                : `All students of ${course}`
            }
            facts={
              [
                minutes === null ? "Until it closes" : `${minutes} minutes`,
                opensAt &&
                  `${capital(dayName(opensAt))} from ${timeOfDay(opensAt)}`,
              ]
                .filter(Boolean)
                .join(", ") || undefined
            }
          >
            <Button variant="secondary" size="sm" onClick={onChangeTime}>
              Change
            </Button>
          </Row>
        </Rows>
      </Section>
      {chosen && (
        <NeedsDialog
          key={chosen.username}
          student={chosen}
          needs={needs[chosen.username]}
          minutes={minutes}
          onClose={() => setChosen(null)}
          onSave={(next) => {
            setNeeds(chosen.username, next);
            setChosen(null);
          }}
        />
      )}
    </>
  );
}
