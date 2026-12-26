import { useId, useState } from "react";

import { useRefresh } from "@/hooks/use-refresh";
import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

import type { CoursePage } from "../StaffCourse";

/** Who to start with, nobody for a pasted list. */
export interface Moving {
  person?: { username: string; name: string };
  section?: string | null;
}

export function SectionDialog({
  course,
  moving,
  onClose,
}: {
  course: CoursePage;
  /** Closed without one. */
  moving: Moving | undefined;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!moving} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {moving && <Form course={course} moving={moving} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

const linesOf = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

function Form({
  course: { id: courseId, sections },
  moving: { person, section: before },
  onClose,
}: {
  course: CoursePage;
  moving: Moving;
  onClose: () => void;
}) {
  const id = useId();
  const refresh = useRefresh();
  const [section, setSection] = useState(before ?? "");
  const [text, setText] = useState("");
  const [unknown, setUnknown] = useState<string[]>([]);
  const lines = person ? [person.username] : linesOf(text);
  const move = api.staffCourses.setSection.useMutation({
    onSuccess: (result) => {
      refresh();
      toast.done(
        result.section === null
          ? `${person?.name ?? plural(result.changed, "student")} has no section now`
          : `${person?.name ?? plural(result.changed, "student")} in section ${result.section}`,
      );
      if (result.unknown.length === 0) return onClose();
      setUnknown(result.unknown);
      setText(result.unknown.join("\n"));
    },
    onError: (error) => toast.failed("change the section", error),
  });
  const save = (name: string | null) =>
    move.mutate({ courseId, section: name, lines });

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save(section.trim());
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {person ? `Section of ${person.name}` : "Put students in a section"}
        </DialogTitle>
        <DialogDescription>
          {person
            ? "Reports can show each section on its own."
            : "Everybody keeps the same classes. Reports can then show each section on its own."}
        </DialogDescription>
      </DialogHeader>
      <div>
        <Label htmlFor={`${id}-name`}>Section</Label>
        <Input
          id={`${id}-name`}
          value={section}
          required
          maxLength={20}
          autoComplete="off"
          placeholder="A"
          onChange={(event) => setSection(event.currentTarget.value)}
          className="mt-2"
        />
        {sections.length > 0 && (
          <div
            role="group"
            aria-label="Sections of this course"
            className="mt-2.5 flex flex-wrap gap-1.5"
          >
            {sections.map((name) => (
              <Button
                key={name}
                type="button"
                size="sm"
                variant={name === section.trim() ? "default" : "secondary"}
                aria-pressed={name === section.trim()}
                onClick={() => setSection(name)}
                className="h-8 min-w-9.5 px-2.75 max-md:h-11 max-md:min-w-11"
              >
                {name}
              </Button>
            ))}
          </div>
        )}
      </div>
      {!person && (
        <div>
          <Label htmlFor={`${id}-people`}>Roll numbers</Label>
          <Textarea
            id={`${id}-people`}
            value={text}
            required
            rows={6}
            spellCheck={false}
            aria-describedby={`${id}-hint`}
            onChange={(event) => setText(event.currentTarget.value)}
            className="mt-2 max-h-[40dvh] min-h-36"
          />
          <p
            id={`${id}-hint`}
            role="status"
            className="text-muted-foreground text-small mt-1.5"
          >
            {unknown.length > 0
              ? `${plural(unknown.length, "line")} left: no student of this course has this roll number. The others are saved.`
              : "One student per line. You can paste rows from any sheet, names may stand beside the numbers."}
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-2 max-sm:*:flex-1">
        <Button
          type="submit"
          disabled={!section.trim() || lines.length === 0 || move.isPending}
        >
          Save
        </Button>
        {person && before && (
          <Button
            type="button"
            variant="secondary"
            disabled={move.isPending}
            onClick={() => save(null)}
          >
            No section
          </Button>
        )}
      </div>
    </form>
  );
}
