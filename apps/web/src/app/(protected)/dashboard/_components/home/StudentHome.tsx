"use client";

import { Check } from "lucide-react";

import { ClassCard } from "@/components/learn/ClassCard";
import { LinkRow } from "@/components/learn/LinkRow";
import { Quote } from "@/components/learn/Quote";
import { Section } from "@/components/learn/Section";
import { WorkRow } from "@/components/learn/WorkRow";
import type { SessionUser } from "@/lib/auth";
import { dayName } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";

import { bannerProps } from "./banner-props";
import { Banner } from "./Banner";
import { HomeSkeleton } from "./HomeSkeleton";

type Home = Extract<
  RouterOutputs["home"]["student"],
  { severalCourses: boolean }
>;

export default function StudentHome({ user }: { user: SessionUser }) {
  const { data, isError, refetch } = api.home.student.useQuery();
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <HomeSkeleton />
    );
  }

  const home = "severalCourses" in data ? data : null;
  const classes = <LatestClasses home={home} />;
  // Class rows are narrow and stand beside the work, photos need the width.
  const beside =
    home !== null && !home.severalCourses && home.classes.length > 0;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <Banner {...bannerProps(data.banner, user.organization?.name)} />
      {beside ? (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:gap-12">
          <div className="min-w-0">
            <ToDo home={home} />
            {home.mark && <LatestMark mark={home.mark} />}
          </div>
          {classes}
        </div>
      ) : (
        <>
          <ToDo home={home} />
          {classes}
          {home?.mark && <LatestMark mark={home.mark} />}
        </>
      )}
    </div>
  );
}

function ToDo({ home }: { home: Home | null }) {
  const none = !home || home.work.total === 0;
  return (
    <Section
      title="To do"
      link={
        none ? undefined : { label: "All assignments", href: "/assignments" }
      }
    >
      {none ? (
        <EmptyState thing="memo" title="Nothing to hand in yet">
          Your first assignment shows here.
        </EmptyState>
      ) : home.toHandIn.length === 0 ? (
        <EmptyState thing="party" title="Everything is handed in">
          New assignments show here.
        </EmptyState>
      ) : (
        <ul className="divide-line divide-y">
          {home.toHandIn.map((item, index) => (
            <WorkRow
              key={item.id}
              {...item}
              showCourse={home.severalCourses}
              primary={index === 0}
            />
          ))}
        </ul>
      )}
    </Section>
  );
}

function LatestClasses({ home }: { home: Home | null }) {
  if (!home || home.banner.kind === "no-class") {
    return (
      <Section title="Latest classes">
        <EmptyState thing="calendar" title="No class yet">
          Recordings stay here, so you can go back to them before a test.
        </EmptyState>
      </Section>
    );
  }
  if (home.classes.length === 0) return null;
  if (!home.severalCourses) {
    return (
      <Section
        title="Latest classes"
        link={{
          label: "All classes",
          href: `/courses/detail?id=${home.banner.course.id}`,
        }}
      >
        <ul className="divide-line divide-y">
          {home.classes.map(({ id, title, number, date, recorded, course }) => {
            const day = dayName(date);
            return (
              <LinkRow
                key={id}
                href={`/courses/class?id=${course.id}&classId=${id}`}
                mark={number}
                title={title}
                facts={`${recorded ? "Recorded" : "Live"} ${day}`}
              />
            );
          })}
        </ul>
      </Section>
    );
  }
  return (
    <Section
      title="Latest classes"
      link={{ label: "All courses", href: "/courses" }}
    >
      <div className="grid grid-cols-3 gap-5 max-md:-mx-4 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:[scrollbar-width:none] max-md:gap-3 max-md:overflow-x-auto max-md:px-4 max-md:*:w-65.5 max-md:*:shrink-0 max-md:*:snap-start">
        {home.classes.map((item) => (
          <ClassCard key={item.id} {...item} />
        ))}
      </div>
    </Section>
  );
}

function LatestMark({ mark }: { mark: NonNullable<Home["mark"]> }) {
  const { assignment, at, by, text, score, maxScore, classNumber } = mark;
  const day = dayName(at);
  const href = `/assignments/detail?id=${assignment.id}`;
  if (text && by) {
    return (
      <div className="mt-6">
        <Quote
          by={by}
          source={`${by.name}${by.isMentor ? ", your mentor" : ""}, on ${assignment.title}. ${
            maxScore ? `${score} of ${maxScore}` : `${score} points`
          }.`}
        >
          {text}
        </Quote>
      </div>
    );
  }
  return (
    <Section title={`Marked ${/^\d/.test(day) ? "on " : ""}${day}`}>
      <ul>
        <LinkRow
          href={href}
          mark={<Check />}
          title={assignment.title}
          facts={[
            classNumber && `Class ${classNumber}`,
            by ? by.name : "Marked by the tests",
          ]}
          aside={
            <span className="text-muted-foreground text-small shrink-0">
              <b className="text-foreground text-lg font-[650] tracking-[-0.02em]">
                {score}
              </b>{" "}
              {maxScore ? `of ${maxScore}` : score === 1 ? "point" : "points"}
            </span>
          }
        />
      </ul>
    </Section>
  );
}
