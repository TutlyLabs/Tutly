"use client";

import { Eye } from "lucide-react";

import { groupCourses } from "@/lib/batches";
import { DUE_CHOICES, indiaDay } from "@/lib/due-date";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Facts, Panel } from "@tutly/ui/panel";
import { Switch } from "@tutly/ui/switch";
import { LANGUAGES } from "@tutly/utils/code-run";
import { classTitle } from "@tutly/utils/titles";

import { type Form, languagesOf, PROGRAM_LANGUAGES } from "../_lib/form";
import { Choice } from "./Choice";

const NO_CLASS = "none";

/** The other batches of the same course. */
export function useOtherBatches(courseId: string) {
  const { data } = api.staffCourses.list.useQuery();
  const group = groupCourses(data ?? []).find(({ courses }) =>
    courses.some(({ id }) => id === courseId),
  );
  return (group?.courses ?? []).filter(({ id }) => id !== courseId);
}

const HAND_INS = [1, 3, 5, 10];

function dueChoices(dueDay: string) {
  const today = new Date();
  const days = DUE_CHOICES.map(({ label, days }) => ({
    value: indiaDay(today, days),
    label,
  }));
  const isListed = !dueDay || days.some(({ value }) => value === dueDay);
  return [
    { value: "", label: "No date" },
    ...days,
    ...(isListed
      ? []
      : [
          {
            value: dueDay,
            label: capital(dayName(new Date(`${dueDay}T12:00:00+05:30`))),
          },
        ]),
  ];
}

export function SidePanel({
  form,
  onChange,
  isNew,
  also,
  onAlso,
  missing,
  isSaving,
  onSave,
  onTry,
}: {
  form: Form;
  onChange: (changes: Partial<Form>) => void;
  isNew: boolean;
  /** Also into the other batches. */
  also: boolean;
  onAlso: (also: boolean) => void;
  missing: string | null;
  isSaving: boolean;
  onSave: () => void;
  /** Left out until there is something to try. */
  onTry?: () => void;
}) {
  const courses = api.staffCourses.list.useQuery();
  const page = api.staffCourses.page.useQuery(
    { courseId: form.courseId },
    { enabled: form.courseId !== "" },
  );
  const others = useOtherBatches(form.courseId);
  const languages = languagesOf(form);
  const classes = page.data?.classList ?? [];
  return (
    <Panel title="Where and how" className="lg:sticky lg:top-0">
      <Facts
        items={[
          {
            name: "Course",
            value: isNew ? (
              <Choice
                isPlain
                label="Course"
                value={form.courseId}
                options={(courses.data ?? [])
                  .filter(({ isOver, id }) => !isOver || id === form.courseId)
                  .map(({ id, title }) => ({ value: id, label: title }))}
                onChange={(courseId) => onChange({ courseId, classId: null })}
              />
            ) : (
              page.data?.title
            ),
          },
          {
            name: "Class",
            value: (
              <Choice
                isPlain
                label="Class"
                value={form.classId ?? NO_CLASS}
                options={[
                  { value: NO_CLASS, label: "None" },
                  ...classes.map(({ id, title }) => ({
                    value: id,
                    label: classTitle(title),
                  })),
                ]}
                onChange={(id) =>
                  onChange({ classId: id === NO_CLASS ? null : id })
                }
              />
            ),
          },
          {
            name: "Languages",
            value:
              languages.length === PROGRAM_LANGUAGES.length
                ? "All"
                : languages.length > 2
                  ? `${languages.length} languages`
                  : languages.map((id) => LANGUAGES[id].name).join(", "),
          },
          {
            name: "Hand in",
            value: (
              <Choice
                isPlain
                label="Hand in"
                value={String(form.maxAttempts ?? "")}
                options={[
                  { value: "", label: "As often as they like" },
                  ...[...new Set([...HAND_INS, form.maxAttempts ?? 1])]
                    .sort((a, b) => a - b)
                    .map((times) => ({
                      value: String(times),
                      label: times === 1 ? "Once" : `${times} times`,
                    })),
                ]}
                onChange={(times) =>
                  onChange({ maxAttempts: times ? Number(times) : null })
                }
              />
            ),
          },
          {
            name: "Due",
            value: (
              <Choice
                isPlain
                label="Due"
                value={form.dueDay}
                options={dueChoices(form.dueDay)}
                onChange={(dueDay) => onChange({ dueDay })}
              />
            ),
          },
        ]}
      />
      {isNew && others.length > 0 && (
        <label className="mt-1 flex cursor-pointer items-center justify-between gap-3 py-1.5 text-[0.90625rem] font-semibold">
          Also for {others.map(({ label }) => label).join(", ")}
          <Switch checked={also} onCheckedChange={onAlso} />
        </label>
      )}
      <div className="mt-3.5 grid gap-2.5">
        {onTry && (
          <Button
            type="button"
            variant="secondary"
            onClick={onTry}
            className="bg-track"
          >
            <Eye /> Try it as a student
          </Button>
        )}
        <Button
          type="button"
          onClick={onSave}
          disabled={missing !== null || isSaving}
        >
          {isNew ? "Publish" : "Save"}
        </Button>
      </div>
      <p
        role="status"
        className="text-muted-foreground text-small mt-3 text-center"
      >
        {missing ?? (isNew ? "Students see it at once." : "")}
      </p>
    </Panel>
  );
}
