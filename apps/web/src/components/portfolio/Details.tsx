import Link from "next/link";
import { Briefcase, ChevronRight } from "lucide-react";

import { BadgePicture } from "@/components/badges/BadgePicture";
import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { certificatePath } from "@/lib/work-path";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { cn } from "@tutly/utils";
import { BADGES } from "@tutly/utils/engagement";

import type { Page } from "./types";
import { Expandable } from "./Expandable";
import { SkillTile, Tile } from "./marks";
import {
  counted,
  firstName,
  inMonth,
  lastMonth,
  period,
  rowsOf,
  textOf,
  WAITS,
  WAITS_ON_PHONE,
} from "./types";

const FIRST_SKILLS = 6;
const FIRST_ON_PHONE = 3;
const FIRST_BADGES = 3;

/** `action` stands beside the title on the owner's own page. */
interface Part {
  page: Page;
  action?: React.ReactNode;
}

export function Skills({ page, action }: Part) {
  const proven = page.proof?.skills ?? [];
  const typed = (page.profile?.skills ?? []).filter(
    (skill) =>
      skill.trim() &&
      !proven.some(({ name }) => name.toLowerCase() === skill.toLowerCase()),
  );
  const skills = [
    ...proven.map(({ name, count, lastAt }) => ({
      name,
      text: `${counted(count, "assignment")}, ${count === 1 ? "in" : "last in"} ${lastMonth(lastAt)}`,
    })),
    ...typed.map((name) => ({
      name,
      text: `Added by ${firstName(page.name)}`,
    })),
  ];
  if (skills.length === 0) return null;
  const rows = (
    <Rows className="md:*:border-line md:grid md:grid-cols-2 md:gap-x-8 md:divide-y-0 md:[&>li:nth-child(n+3)]:border-t">
      {skills.map(({ name, text }, index) => (
        <Row
          key={name}
          lead={<SkillTile skill={name} />}
          title={name}
          facts={text}
          className={cn(
            index >= FIRST_ON_PHONE && WAITS_ON_PHONE,
            index >= FIRST_SKILLS && WAITS,
          )}
        />
      ))}
    </Rows>
  );
  return (
    <Section title="Skills" aside={action}>
      {skills.length > FIRST_ON_PHONE ? (
        <Expandable
          total={skills.length}
          className={cn(skills.length <= FIRST_SKILLS && "md:hidden")}
        >
          {rows}
        </Expandable>
      ) : (
        rows
      )}
    </Section>
  );
}

export function Experience({ page, action }: Part) {
  const jobs = rowsOf(page.profile?.experiences).filter(
    (job) => textOf(job, "role") || textOf(job, "company"),
  );
  if (jobs.length === 0) return null;
  return (
    <Section title="Experience" aside={action}>
      <Rows>
        {jobs.map((job, index) => (
          <li key={index} className="flex items-start gap-3.5 py-3.25">
            <Tile icon={Briefcase} />
            <div className="min-w-0 flex-1">
              <h3 className="text-item">
                {[textOf(job, "role"), textOf(job, "company")]
                  .filter(Boolean)
                  .join(", ")}
              </h3>
              <p className="text-muted-foreground text-small">
                {[
                  period(textOf(job, "startDate"), textOf(job, "endDate")),
                  textOf(job, "workCity"),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              {textOf(job, "description") && (
                <p className="mt-1 text-pretty">{textOf(job, "description")}</p>
              )}
            </div>
          </li>
        ))}
      </Rows>
    </Section>
  );
}

export function Badges({ page: { badges } }: { page: Page }) {
  if (badges.length === 0) return null;
  const wall = (
    <ul className="mt-3 grid grid-cols-3 gap-x-1.5 gap-y-4 text-center">
      {badges.map(({ id, count }, index) => (
        <li
          key={id}
          className={cn(
            "flex min-w-0 flex-col items-center gap-1.5",
            index >= FIRST_BADGES && WAITS,
          )}
        >
          <BadgePicture id={id} count={count} size={72} />
          <span className="text-[0.8125rem] leading-[1.3] font-[550] text-balance">
            {BADGES[id].name}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <Section title="Badges">
      {badges.length > FIRST_BADGES ? (
        <Expandable total={badges.length}>{wall}</Expandable>
      ) : (
        wall
      )}
    </Section>
  );
}

/** Finished courses, or until there are any, the running ones. */
export function Courses({ page }: { page: Page }) {
  if (page.certificates.length > 0)
    return (
      <Section title="Certificates">
        <Rows>
          {page.certificates.map(({ number, courseTitle, finishedAt }) => (
            <Row
              key={number}
              lead={<SubjectLogo course={courseTitle} size={42} />}
              title={
                <Link
                  href={certificatePath(number)}
                  className="underline-offset-4 group-hover/link:underline after:absolute after:inset-0"
                >
                  {courseTitle}
                </Link>
              }
              facts={inMonth(finishedAt)}
              className="group/link relative"
            >
              <ChevronRight
                className="text-muted-foreground size-4.5"
                aria-hidden
              />
            </Row>
          ))}
        </Rows>
      </Section>
    );

  const isTeacher = page.taughtCourses.length > 0;
  const courses = isTeacher
    ? page.taughtCourses.map((course) => ({ ...course, since: null }))
    : page.enrolledUsers.flatMap(({ course, startDate }) =>
        course ? { ...course, since: startDate } : [],
      );
  if (courses.length === 0) return null;
  return (
    <Section title={isTeacher ? "Teaches" : "Courses"}>
      <Rows>
        {courses.map(({ id, title, since }) => (
          <Row
            key={id}
            lead={<SubjectLogo course={title} size={42} />}
            title={title}
            facts={since && `Since ${inMonth(since)}`}
          />
        ))}
      </Rows>
    </Section>
  );
}

export function About({ page, action }: Part) {
  const about = page.profile?.aboutMe?.trim();
  const hobbies = (page.profile?.hobbies ?? []).filter(Boolean).join(", ");
  if (!about && !hobbies) return null;
  return (
    <Section title="About" aside={action} className="text-pretty">
      {about && (
        <p className="text-muted-foreground whitespace-pre-line">{about}</p>
      )}
      {hobbies && (
        <p className={cn("text-muted-foreground", about && "mt-2")}>
          Likes {hobbies}
        </p>
      )}
    </Section>
  );
}
