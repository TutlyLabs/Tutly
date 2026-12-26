"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  FolderInput,
  Lock,
  Plus,
  UserRoundPlus,
  Users,
} from "lucide-react";

import { PanelLink } from "@/components/learn/PanelLink";
import { useHeading } from "@/components/shell/heading";
import { PageError } from "@/components/states/PageError";
import { hasName } from "@/lib/class-names";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import { CourseSkeleton } from "../student/CourseSkeleton";
import { CourseTabs, CourseTop } from "./CourseTop";
import { addListHref } from "../../../tutor/manage-users/_components/college/hrefs";
import { StaffWeeks } from "./StaffWeeks";

export type CoursePage = RouterOutputs["staffCourses"]["page"];

export default function StaffCourse({ courseId }: { courseId: string }) {
  useHeading("Courses", "/courses");
  const { data, error, refetch } = api.staffCourses.page.useQuery({
    courseId,
  });
  if (!data) {
    return error ? (
      <PageError error={error} onRetry={() => void refetch()} />
    ) : (
      <CourseSkeleton />
    );
  }
  const { canManage, classList } = data;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CourseTop course={data}>
        {canManage && classList.length > 0 && (
          <Button asChild>
            <Link href={`/courses/class/new?id=${courseId}`}>
              <Plus />
              New class
            </Link>
          </Button>
        )}
      </CourseTop>
      {classList.length > 0 && <CourseTabs course={data} now="classes" />}
      {classList.length === 0 ? (
        <NothingYet course={data} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 xl:grid-cols-[minmax(0,1fr)_19.5rem]">
          <StaffWeeks course={data} />
          <aside className="flex flex-col gap-4 max-xl:mt-7">
            {canManage ? (
              <ManagePanels course={data} />
            ) : (
              <GroupAttendance course={data} />
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function NothingYet({ course: { id, canManage } }: { course: CoursePage }) {
  const router = useRouter();
  if (!canManage) {
    return (
      <EmptyState thing="calendar" title="No class yet" className="mt-7">
        Classes show up here as soon as the instructor adds them.
      </EmptyState>
    );
  }
  return (
    <Section title="First steps" className="max-w-[51.5rem]">
      <Rows>
        <Row
          lead={
            <RowMark>
              <Plus aria-hidden />
            </RowMark>
          }
          title="Add the first class"
          facts="A name and a date are enough"
        >
          <Button asChild>
            <Link href={`/courses/class/new?id=${id}`}>Add</Link>
          </Button>
        </Row>
        {[
          {
            icon: Users,
            title: "Bring your students",
            text: "Paste names and roll numbers from any sheet",
            action: "Paste",
            href: addListHref(id),
          },
          {
            icon: UserRoundPlus,
            title: "Choose mentors",
            text: "Each of them looks after a part of the students",
            action: "Choose",
            href: `/courses/manage?id=${id}&show=mentors`,
          },
        ].map(({ icon: Icon, title, text, action, href }) => (
          <Row
            key={title}
            lead={
              <RowMark>
                <Icon aria-hidden />
              </RowMark>
            }
            title={title}
            facts={text}
          >
            <Button
              variant="secondary"
              aria-label={`${action}: ${title}`}
              onClick={() => router.push(href)}
            >
              {action}
            </Button>
          </Row>
        ))}
      </Rows>
    </Section>
  );
}

function ManagePanels({ course }: { course: CoursePage }) {
  const { id, classes, classList, mentorList } = course;
  const unnamed = classList.filter(({ title }) => !hasName(title)).length;
  return (
    <>
      {unnamed > 0 && (
        <Panel title="Class names">
          <p className="text-muted-foreground text-[0.90625rem]">
            {unnamed} of {classes} classes have no name.
          </p>
          <Button asChild variant="secondary" className="mt-3 w-full">
            <Link href={`/courses/names?id=${id}`}>Name them</Link>
          </Button>
        </Panel>
      )}
      {mentorList.length > 0 && (
        <Panel
          title={
            <PanelLink href={`/courses/manage?id=${id}&show=mentors`}>
              Mentors
            </PanelLink>
          }
        >
          <Facts
            items={mentorList.map(({ person, students }) => ({
              name: person.name,
              value: students,
            }))}
          />
        </Panel>
      )}
      <nav aria-label="More about the classes">
        {[
          {
            href: `/courses/move?id=${id}`,
            icon: FolderInput,
            words: "Move classes to another week",
          },
          {
            href: `/courses/recordings?id=${id}`,
            icon: Lock,
            words: "Who can open the recordings",
          },
        ].map(({ href, icon: Icon, words }) => (
          <Link
            key={href}
            href={href}
            className="text-muted-foreground text-small hover:text-foreground flex items-center gap-2.25 rounded-lg px-5 py-1.5 transition-colors duration-150"
          >
            <Icon className="size-4" aria-hidden />
            <span className="flex-1">{words}</span>
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        ))}
      </nav>
    </>
  );
}

/** Over all classes with attendance, for the own students of a mentor. */
function GroupAttendance({
  course: { classList, ownStudents },
}: {
  course: CoursePage;
}) {
  const counts = classList.flatMap(({ present }) => present ?? []);
  if (!ownStudents || counts.length === 0) return null;
  const came = counts.reduce((sum, present) => sum + present, 0);
  const share = Math.round((came / (counts.length * ownStudents)) * 100);
  return (
    <Panel title="Attendance">
      <Progress value={share} max={100} label="Attendance of your group" />
      <p className="text-muted-foreground mt-2.5 text-[0.90625rem]">
        {share}% on average
      </p>
    </Panel>
  );
}
