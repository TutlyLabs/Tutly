"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Trash2 } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { MessageButton } from "@/components/learn/MessageButton";
import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { useHeading } from "@/components/shell/heading";
import { studentHref } from "@/app/(protected)/tutor/report/_components/hrefs";
import { useRefresh } from "@/hooks/use-refresh";
import { firstName } from "@/lib/first-name";
import { dayName, onDay } from "@/lib/when";
import { authClient } from "@/server/auth/client";
import { api, type RouterOutputs } from "@/trpc/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import { EVERYBODY, personHref } from "./hrefs";
import { PasswordDialog } from "./passwords/PasswordDialog";
import { PeopleSkeleton } from "./PeopleSkeleton";
import { PersonFields, type PersonDraft } from "./PersonFields";

type Person = RouterOutputs["people"]["one"];
type Course = Person["courses"][number];

const PAGE = "mx-auto max-w-[73.5rem]";

export function PersonPage({ username }: { username: string }) {
  useHeading("Everybody", EVERYBODY);
  const { data, isError, error, refetch } = api.people.one.useQuery(
    { username },
    { refetchOnWindowFocus: false },
  );
  if (data) return <Loaded key={data.person.id} data={data} />;
  if (!isError)
    return (
      <div className={PAGE}>
        <PeopleSkeleton />
      </div>
    );
  return error.data?.code === "NOT_FOUND" ? (
    <div className={PAGE}>
      <p className="text-muted-foreground mb-4">
        Nobody in your college has this number.
      </p>
      <Button asChild variant="secondary">
        <Link href={EVERYBODY}>Everybody</Link>
      </Button>
    </div>
  ) : (
    <LoadError onRetry={() => void refetch()} className={PAGE} />
  );
}

function Loaded({ data }: { data: Person }) {
  const { person, email, role, lastHere, courses } = data;
  const { user } = useAuthSession();
  const router = useRouter();
  const refresh = useRefresh();
  const isSelf = user?.id === person.id;
  const [draft, setDraft] = useState<PersonDraft>({
    name: person.name,
    username: person.username,
    email: email ?? "",
    role,
  });
  const isSame =
    draft.name.trim() === person.name &&
    draft.username.trim() === person.username &&
    draft.email.trim() === (email ?? "") &&
    draft.role === role;
  const save = api.people.save.useMutation({
    onSuccess: ({ username }) => {
      toast.saved();
      refresh();
      if (username !== person.username) router.replace(personHref(username));
    },
    onError: (error) => toast.failed("save it", error),
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({
          id: person.id,
          name: draft.name,
          username: draft.username,
          email: draft.email.trim() || null,
          role: draft.role,
        });
      }}
      className={PAGE}
    >
      <header className="mb-6 flex flex-wrap items-center gap-4">
        <PersonAvatar accountId={person.id} src={person.image} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:text-[1.625rem]">
            {person.name}
          </h1>
          <Parts className="text-muted-foreground mt-0.5 text-[0.9375rem]">
            {person.username}
            {lastHere ? `Last here ${onDay(lastHere)}` : "Never here"}
          </Parts>
        </div>
        {!isSelf && <MessageButton userId={person.id} name={person.name} />}
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div className="grid content-start gap-6">
          <PersonFields
            draft={draft}
            onChange={setDraft}
            canChangeRole={!isSelf}
          />
          {!isSame && (
            <Button
              type="submit"
              disabled={save.isPending}
              className="max-md:w-full md:justify-self-start"
            >
              Save
            </Button>
          )}
          <Section title="Courses" className="mt-1">
            {courses.length === 0 ? (
              <p className="text-muted-foreground">Not in a course yet.</p>
            ) : (
              <Rows>
                {courses.map((course) => (
                  <CourseRow
                    key={course.id}
                    course={course}
                    username={person.username}
                    isStudent={role === "STUDENT"}
                  />
                ))}
              </Rows>
            )}
          </Section>
          {!isSelf && <Rare person={person} />}
        </div>
        <aside className="flex flex-col gap-4 max-lg:mt-8">
          {!isSelf && <SignIn data={data} />}
        </aside>
      </div>
    </form>
  );
}

function CourseRow({
  course: { id, title, since, mentor, attended, held, handedIn, work },
  username,
  isStudent,
}: {
  course: Course;
  username: string;
  isStudent: boolean;
}) {
  return (
    <Row
      className="flex-wrap max-md:*:nth-2:basis-[calc(100%-3.5rem)] md:flex-nowrap"
      lead={<SubjectLogo course={title} size={40} />}
      title={
        isStudent ? (
          <Link
            href={studentHref(id, username)}
            className="underline-offset-4 hover:underline"
          >
            {title}
          </Link>
        ) : (
          title
        )
      }
      facts={
        isStudent
          ? [
              held > 0 && `${attended} of ${held} classes`,
              work > 0 && `${handedIn} of ${work} handed in`,
              held === 0 && work === 0 && `Since ${dayName(since)}`,
            ].filter(Boolean)
          : `Since ${dayName(since)}`
      }
    >
      {isStudent && (
        <MentorChoice courseId={id} username={username} mentor={mentor} />
      )}
    </Row>
  );
}

const NOBODY = "nobody here";

function MentorChoice({
  courseId,
  username,
  mentor,
}: {
  courseId: string;
  username: string;
  mentor: Course["mentor"];
}) {
  const refresh = useRefresh();
  const { data: mentors } = api.staffCourses.mentors.useQuery({ courseId });
  const give = api.staffCourses.giveMentors.useMutation({
    onSuccess: () => {
      toast.saved("mentor");
      refresh();
    },
    onError: (error) => toast.failed("change the mentor", error),
  });
  const chosen = give.isPending
    ? give.variables.groups[0]?.mentorUsername
    : mentor?.username;
  if (!mentors) return null;
  return (
    <Select
      value={chosen ?? NOBODY}
      disabled={give.isPending}
      onValueChange={(value) =>
        give.mutate({
          courseId,
          groups: [
            {
              mentorUsername: value === NOBODY ? null : value,
              usernames: [username],
            },
          ],
        })
      }
    >
      <SelectTrigger
        size="sm"
        aria-label="Mentor in this course"
        className="bg-soft dark:bg-soft w-auto max-w-56 rounded-full border-transparent px-3.5 font-semibold max-md:ml-13"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value={NOBODY}>No mentor</SelectItem>
        {mentors.map(({ person }) => (
          <SelectItem key={person.id} value={person.username}>
            {person.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const PASSWORDS: Record<Person["password"], string> = {
  own: "Own password",
  temporary: "First one, not used yet",
  none: "None yet",
};

function SignIn({
  data: { person, isDisabled, password, mobile },
}: {
  data: Person;
}) {
  const id = useId();
  const refresh = useRefresh();
  const [isAsking, setAsking] = useState(false);
  const [made, setMade] = useState<string>();
  const turn = api.users.disableUser.useMutation({
    onSuccess: ({ action }) => {
      toast.done(
        action === "disabled"
          ? `${firstName(person.name)} cannot sign in any more`
          : `${firstName(person.name)} can sign in again`,
      );
      refresh();
    },
    onError: (error) => toast.failed("change it", error),
  });
  const make = api.people.newPassword.useMutation({
    onSuccess: ({ oneTimePassword }) => setMade(oneTimePassword),
    onError: (error) => toast.failed("make a password", error),
  });
  return (
    <Panel title="Sign-in">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <label
          htmlFor={id}
          className="flex-1 cursor-pointer py-2 text-[0.90625rem] font-semibold"
        >
          Can sign in
        </label>
        <Switch
          id={id}
          checked={!isDisabled}
          disabled={turn.isPending}
          onCheckedChange={() => turn.mutate({ id: person.id })}
        />
      </div>
      <Facts
        items={[
          { name: "Password", value: PASSWORDS[password] },
          ...(mobile ? [{ name: "Mobile", value: mobile }] : []),
        ]}
      />
      <Button
        type="button"
        variant="secondary"
        className="mt-3 w-full"
        disabled={isDisabled || make.isPending}
        onClick={() =>
          password === "own" ? setAsking(true) : make.mutate({ id: person.id })
        }
      >
        Make a first password
      </Button>
      <AlertDialog open={isAsking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Take away the password of {person.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The own password stops working, and {firstName(person.name)} is
              signed out everywhere. The first password you get works once.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => make.mutate({ id: person.id })}>
              Make a new one
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {made && (
        <PasswordDialog
          title={`A first password for ${firstName(person.name)}`}
          name={person.name}
          password={made}
          onClose={() => {
            setMade(undefined);
            refresh();
          }}
        />
      )}
    </Panel>
  );
}

/** Rarely needed, so quiet and at the end. */
function Rare({ person }: { person: Person["person"] }) {
  const router = useRouter();
  const refresh = useRefresh();
  const [isAsking, setAsking] = useState(false);
  const remove = api.users.deleteUser.useMutation({
    onSuccess: () => {
      toast.deleted("account");
      router.push(EVERYBODY);
      refresh();
    },
    // With any history the server refuses, and says what to do instead.
    onError: (error) => toast.failed("delete the account", error),
  });
  const seeAs = async () => {
    try {
      const { data, error } = await authClient.admin.impersonateUser({
        userId: person.id,
      });
      if (error) throw new Error(error.message);
      if (data) window.location.href = "/dashboard";
    } catch (error) {
      toast.failed("open Tutly as this person", error);
    }
  };
  const quiet =
    "text-muted-foreground relative flex cursor-pointer items-center gap-2 text-[0.90625rem] font-medium transition-colors duration-150 after:absolute after:-inset-2";
  return (
    <div className="flex flex-wrap gap-x-7 gap-y-4 pt-1">
      <button
        type="button"
        onClick={() => void seeAs()}
        className={`${quiet} hover:text-foreground`}
      >
        <Eye aria-hidden className="size-4.25" />
        See Tutly as {firstName(person.name)}
      </button>
      <button
        type="button"
        disabled={remove.isPending}
        onClick={() => setAsking(true)}
        className={`${quiet} hover:text-danger`}
      >
        <Trash2 aria-hidden className="size-4.25" />
        Delete this account
      </button>
      <AlertDialog open={isAsking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {person.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This only works for an account that was never used, and it cannot
              be undone. For everybody else, turn off the sign-in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate({ id: person.id })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
