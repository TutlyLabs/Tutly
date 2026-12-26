"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

import { useHeading } from "@/components/shell/heading";
import { useRefresh } from "@/hooks/use-refresh";
import { firstName } from "@/lib/first-name";
import { useKeepsRight } from "@/lib/permissions/client";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Label } from "@tutly/ui/label";
import { Panel } from "@tutly/ui/panel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { toast } from "@tutly/ui/toast";

import { CANNOT_SIGN_IN, EVERYBODY } from "./hrefs";
import { PasswordDialog } from "./passwords/PasswordDialog";
import { PersonFields, type PersonDraft } from "./PersonFields";

const NO_COURSE = "none";
const EMPTY: PersonDraft = {
  name: "",
  username: "",
  email: "",
  role: "STUDENT",
};

/** One person, with a first password straight away. */
export function NewPersonPage({ courseId }: { courseId: string | undefined }) {
  const back = courseId ? `/courses/manage?id=${courseId}` : EVERYBODY;
  useHeading("Add a person", back);
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const { client } = api.useUtils();
  const [draft, setDraft] = useState(EMPTY);
  const mayEnrol = useKeepsRight("instructors_add_people");
  const [chosen, setCourse] = useState(courseId ?? NO_COURSE);
  const course = mayEnrol ? chosen : NO_COURSE;
  const [isAdding, setAdding] = useState(false);
  const [made, setMade] = useState<{ name: string; password: string }>();
  const { data: courses } = api.staffCourses.list.useQuery();

  const add = async () => {
    setAdding(true);
    try {
      const row = { ...draft, row: 1 };
      const [result] = await client.people.checkList.mutate({ rows: [row] });
      if (result?.kind !== "new") {
        toast.check(
          result?.kind === "problem"
            ? result.text
            : `${draft.username} is on Tutly already`,
        );
        return;
      }
      const [person] = await client.people.create.mutate({
        role: draft.role,
        rows: [row],
      });
      // From here on the person exists, so a password is always made.
      if (course !== NO_COURSE) {
        await client.staffCourses.addPeople
          .mutate({ courseId: course, usernames: [person!.username] })
          .catch((error: unknown) =>
            toast.failed("add them to the course", error),
          );
      }
      try {
        const { oneTimePassword } = await client.people.newPassword.mutate({
          id: person!.id,
        });
        setMade({ name: draft.name.trim(), password: oneTimePassword });
      } catch (error) {
        toast.failed("make a password", error);
        // The person waits there for one.
        router.push(CANNOT_SIGN_IN);
      }
    } catch (error) {
      toast.failed("add this person", error);
    } finally {
      setAdding(false);
      refresh();
    }
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
      className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
    >
      <div className="grid content-start gap-6">
        <PersonFields draft={draft} onChange={setDraft} />
        <div hidden={!mayEnrol}>
          <Label htmlFor={`${id}-course`}>Course</Label>
          <Select value={course} onValueChange={setCourse}>
            <SelectTrigger id={`${id}-course`} className="mt-2 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_COURSE}>Without a course</SelectItem>
              {courses
                ?.filter(({ isOver, id: one }) => !isOver || one === courseId)
                .map(({ id: one, title }) => (
                  <SelectItem key={one} value={one}>
                    {title}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <aside className="max-lg:mt-7">
        <Panel
          title={draft.name.trim() || "New person"}
          className="lg:sticky lg:top-0"
        >
          <Button type="submit" disabled={isAdding} className="mt-1 w-full">
            {isAdding ? "Adding" : "Add"}
          </Button>
          <p className="text-muted-foreground text-small mt-3 text-center">
            Then you see a first password
            {draft.name.trim() && ` for ${firstName(draft.name)}`}.
          </p>
        </Panel>
      </aside>
      {made && (
        <PasswordDialog
          title={`${firstName(made.name)} is in`}
          name={made.name}
          password={made.password}
          onClose={() => router.push(back)}
        >
          <Button
            variant="secondary"
            onClick={() => {
              setMade(undefined);
              setDraft({ ...EMPTY, role: draft.role });
            }}
          >
            Add another person
          </Button>
        </PasswordDialog>
      )}
    </form>
  );
}
