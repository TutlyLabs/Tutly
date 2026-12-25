"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";

import {
  ClassRow,
  type Outline,
  type OutlineClass,
} from "@/components/learn/ClassRow";
import { WorkRow } from "@/components/learn/WorkRow";
import { useHeading } from "@/components/shell/heading";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { cn } from "@tutly/utils";
import { folderTitle } from "@tutly/utils/titles";

import { CourseHeader } from "./CourseHeader";
import { CourseSkeleton } from "./CourseSkeleton";

const OPEN_FOLDERS = 2;
const FIRST_ROWS = 10;
const CLOSED_FOLDERS = 3;

export function StudentCourse({
  courseId,
  single,
}: {
  courseId: string;
  /** The only course: there is no list to go back to. */
  single?: boolean;
}) {
  useHeading("Courses", single ? undefined : "/courses");
  const { data, isError, refetch } = api.studentCourse.outline.useQuery({
    courseId,
  });
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <CourseSkeleton />
    );
  }
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CourseHeader outline={data} />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:gap-12">
        <div className="min-w-0">
          <Classes outline={data} />
        </div>
        <aside>
          <People outline={data} />
          <Totals outline={data} />
        </aside>
      </div>
    </div>
  );
}

interface Folder {
  id: string;
  title: string;
  classes: OutlineClass[];
}

/** Folders by their newest class. Classes without one come as "Classes". */
function toFolders(classes: OutlineClass[]): Folder[] {
  const folders = new Map<string, Folder>();
  for (const item of classes) {
    const id = item.folder?.id ?? "none";
    const folder = folders.get(id) ?? {
      id,
      title: item.folder ? folderTitle(item.folder.title) : "Classes",
      classes: [],
    };
    folder.classes.push(item);
    folders.set(id, folder);
  }
  return [...folders.values()];
}

function Classes({ outline }: { outline: Outline }) {
  const { course, classes, coming, otherWork } = outline;
  const [all, setAll] = useState(false);
  const [allFolders, setAllFolders] = useState(false);
  const folders = useMemo(() => toFolders(classes), [classes]);
  const open = all ? folders : folders.slice(0, OPEN_FOLDERS);
  const folded = all ? [] : folders.slice(OPEN_FOLDERS);
  const closed =
    allFolders || folded.length <= CLOSED_FOLDERS + 1
      ? folded
      : folded.slice(0, CLOSED_FOLDERS);
  const cut = !all && open.some((folder) => folder.classes.length > FIRST_ROWS);

  return (
    <>
      {coming.length > 0 && (
        <Section title="Coming up">
          <Rows>
            {coming.slice(0, 3).map((item) => (
              <ClassRow key={item.id} courseId={course.id} item={item} />
            ))}
          </Rows>
        </Section>
      )}
      {classes.length === 0 && (
        <Section title="Classes">
          <EmptyState thing="calendar" title="No class yet">
            You get a notice when the first one is up.
          </EmptyState>
        </Section>
      )}
      {open.map((folder, index) => (
        <Section
          key={folder.id}
          title={folder.title}
          aside={
            index === 0 &&
            (folded.length > 0 || cut) && (
              <SectionAction onClick={() => setAll(true)}>
                All {classes.length} classes
              </SectionAction>
            )
          }
        >
          <Rows>
            {folder.classes
              .slice(0, all ? undefined : FIRST_ROWS)
              .map((item) => (
                <ClassRow
                  key={item.id}
                  courseId={course.id}
                  item={item}
                  next={item.id === classes[0]?.id}
                />
              ))}
          </Rows>
        </Section>
      ))}
      {folded.length > 0 && (
        <div className="divide-line border-line mt-6 divide-y border-y">
          {closed.map((folder) => (
            <FoldedFolder
              key={folder.id}
              courseId={course.id}
              folder={folder}
            />
          ))}
        </div>
      )}
      {closed.length < folded.length && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setAllFolders(true)}
        >
          Show all {folders.length}
          {folders.every(({ title }) => /^Week \d/.test(title)) && " weeks"}
        </Button>
      )}
      {otherWork.length > 0 && (
        <Section title="Other assignments">
          <Rows>
            {otherWork.map(({ id, title, dueDate, status }) => (
              <WorkRow
                key={id}
                id={id}
                title={title}
                dueDate={dueDate}
                status={status}
                classNumber={null}
                course={course}
                showCourse={false}
              />
            ))}
          </Rows>
        </Section>
      )}
    </>
  );
}

function FoldedFolder({
  courseId,
  folder,
}: {
  courseId: string;
  folder: Folder;
}) {
  const [open, setOpen] = useState(false);
  const count = folder.classes.length;
  return (
    <div>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full cursor-pointer items-center gap-3.5 rounded-lg py-3.25 text-left"
        >
          <span className="text-item min-w-0 flex-1 truncate">
            {folder.title}
          </span>
          <span className="text-muted-foreground text-small shrink-0">
            {count} {count === 1 ? "class" : "classes"}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "text-muted-foreground size-4.5 shrink-0 transition-transform duration-150",
              open && "rotate-180",
            )}
          />
        </button>
      </h2>
      {open && (
        <Rows className="border-line border-t">
          {folder.classes.map((item) => (
            <ClassRow key={item.id} courseId={courseId} item={item} />
          ))}
        </Rows>
      )}
    </div>
  );
}

function People({ outline: { teacher, mentor } }: { outline: Outline }) {
  const people = [
    { ...teacher, role: "Instructor" },
    ...(mentor && mentor.id !== teacher.id
      ? [{ ...mentor, role: "Your mentor" }]
      : []),
  ];
  return (
    <Section title="People">
      <Rows>
        {people.map((person) => (
          <Row
            key={person.id}
            lead={
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={44}
              />
            }
            title={person.name}
            facts={person.role}
          >
            <MessageButton userId={person.id} name={person.name} />
          </Row>
        ))}
      </Rows>
    </Section>
  );
}

function MessageButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const open = api.chat.createOrGetDM.useMutation({
    onSuccess: ({ groupId }) => router.push(`/community?g=${groupId}`),
    onError: () => toast.error("Could not open the chat. Try again."),
  });
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={open.isPending}
      aria-label={`Message ${name}`}
      onClick={() => open.mutate({ targetUserId: userId })}
    >
      Message
    </Button>
  );
}

function Totals({ outline: { classes, totals } }: { outline: Outline }) {
  const taken = classes.filter((item) => item.attended !== null);
  const attended = taken.filter((item) => item.attended).length;
  const facts = [
    ...(totals.work > 0
      ? [
          { name: "Assignments to do", value: totals.todo },
          { name: "With your mentor", value: totals.waiting },
          { name: "Marked", value: totals.marked },
        ]
      : []),
    ...(totals.average !== null
      ? [
          {
            name: "Average mark",
            value: <OutOf value={totals.average} of={10} />,
          },
        ]
      : []),
    ...(taken.length > 0
      ? [
          {
            name: "Classes attended",
            value: <OutOf value={attended} of={taken.length} />,
          },
        ]
      : []),
  ];
  if (facts.length === 0) return null;
  return (
    <Panel title="Your progress" className="mt-6">
      <Facts items={facts} />
    </Panel>
  );
}
