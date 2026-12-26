"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { MessageButton } from "@/components/learn/MessageButton";
import { useHeading } from "@/components/shell/heading";
import { capital, dayName } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import { CourseSkeleton } from "../../_components/student/CourseSkeleton";

type Own = RouterOutputs["marks"]["own"];
type Typist = NonNullable<Own[number]["typedBy"]>;

/** What a student sees: the own marks, and who to ask about them. */
export default function OwnMarks({ courseId }: { courseId: string }) {
  const outline = api.studentCourse.outline.useQuery({ courseId });
  const marks = api.marks.own.useQuery({ courseId });
  useHeading(
    outline.data?.course.title ?? "Your marks",
    `/courses/detail?id=${courseId}`,
  );
  if (!outline.data || !marks.data) {
    return outline.isError || marks.isError ? (
      <LoadError
        onRetry={() => {
          void outline.refetch();
          void marks.refetch();
        }}
      />
    ) : (
      <CourseSkeleton />
    );
  }
  const { course, totals } = outline.data;
  const own = marks.data;
  const typists = [
    ...new Map(
      own.flatMap(({ typedBy }): [string, Typist][] =>
        typedBy ? [[typedBy.id, typedBy]] : [],
      ),
    ).values(),
  ];
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:text-[1.625rem]">
        Your marks
      </h1>
      <p className="text-muted-foreground mt-1 text-[0.9375rem]">
        {course.title}
      </p>
      {own.length === 0 ? (
        <EmptyPage thing="memo" title="No marks yet" className="mt-6">
          They stand here as soon as your instructor shows them.
        </EmptyPage>
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
          <div className="min-w-0">
            <Section title="Exams" className="mt-7">
              <Rows>
                {own.map(({ id, name, date, score, outOf }) => (
                  <Row
                    key={id}
                    title={name}
                    facts={date && capital(dayName(new Date(date)))}
                  >
                    <Mark score={score} outOf={outOf} />
                  </Row>
                ))}
              </Rows>
            </Section>
            {totals.average !== null && (
              <Section title="Assignments">
                <Rows>
                  <Row
                    className="relative"
                    title={
                      <Link
                        href="/assignments"
                        className="after:absolute after:inset-0"
                      >
                        Average
                      </Link>
                    }
                    facts={`${totals.marked} marked`}
                  >
                    <Mark score={totals.average} outOf={10} />
                    <ChevronRight
                      aria-hidden
                      className="text-muted-foreground size-4.25 shrink-0"
                    />
                  </Row>
                </Rows>
              </Section>
            )}
          </div>
          {typists.length > 0 && (
            <aside className="max-lg:mt-8 lg:mt-7">
              <Panel title="A mistake?">
                <p className="text-muted-foreground text-[0.90625rem]">
                  {typists.length === 1
                    ? `${typists[0]!.name} typed the marks and can change them.`
                    : "They typed the marks and can change them."}
                </p>
                {typists.length === 1 ? (
                  <div className="mt-3.5">
                    <MessageButton
                      wide
                      userId={typists[0]!.id}
                      name={typists[0]!.name}
                    />
                  </div>
                ) : (
                  <ul className="mt-1.5">
                    {typists.map(({ id, name, image }) => (
                      <li key={id} className="flex items-center gap-3 py-2">
                        <PersonAvatar accountId={id} src={image} size={32} />
                        <span className="min-w-0 flex-1 truncate text-[0.90625rem] font-[550]">
                          {name}
                        </span>
                        <MessageButton userId={id} name={name} />
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}

const Mark = ({ score, outOf }: { score: number | null; outOf: number }) =>
  score === null ? (
    <span className="text-muted-foreground text-[0.9375rem]">Absent</span>
  ) : (
    <span className="text-muted-foreground text-[0.9375rem] whitespace-nowrap tabular-nums">
      <b className="text-foreground text-[1.0625rem] font-[650]">{score}</b> of{" "}
      {outOf}
    </span>
  );
