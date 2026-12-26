"use client";

import Link from "next/link";
import { Check, ChevronDown, ExternalLink, FileText, Play } from "lucide-react";

import { Navigate } from "@/components/auth/Navigate";
import ContentPreview from "@/components/ContentPreview";
import { classHref } from "@/components/learn/ClassRow";
import { MessageButton } from "@/components/learn/MessageButton";
import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { useHeading } from "@/components/shell/heading";
import { capital, dayName, onDay, timeOfDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { useCelebration } from "@tutly/ui/celebrate";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Progress } from "@tutly/ui/progress";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

import { AssignmentSkeleton } from "./AssignmentsSkeleton";
import { HandInPanel, TryAgainPanel } from "./HandIn";
import { ToDoRow } from "./StudentAssignments";
import { TestResults } from "./Tests";
import { YourWork } from "./YourWork";

export type Work = RouterOutputs["studentWork"]["one"];
export type Attempt = Work["attempts"][number];
type Marks = NonNullable<Attempt["marks"]>;

const HOME = "/assignments";
const PAGE = "mx-auto max-w-[73.5rem]";

export default function StudentAssignment({
  assignmentId,
  hasSandbox,
}: {
  assignmentId: string;
  /** Whether projects can be opened in the playground at all. */
  hasSandbox: boolean;
}) {
  useHeading("Assignments", HOME);
  const { data, isError, error, refetch } = api.studentWork.one.useQuery({
    assignmentId,
  });
  if (data?.mode === "CODE")
    return <Navigate to={`/exercises/solve?id=${assignmentId}`} />;
  if (data) return <Loaded work={data} hasSandbox={hasSandbox} />;
  if (!isError) return <AssignmentSkeleton />;
  return error.data?.code === "NOT_FOUND" ? (
    <div className={PAGE}>
      <p className="text-muted-foreground mb-4">
        This assignment is not there any more, or it belongs to another course.
      </p>
      <Button asChild variant="secondary">
        <Link href={HOME}>All assignments</Link>
      </Button>
    </div>
  ) : (
    <LoadError onRetry={() => void refetch()} className={PAGE} />
  );
}

const byBestMark = (a: Attempt, b: Attempt) =>
  (b.marks?.score ?? -1) - (a.marks?.score ?? -1);

function Loaded({ work, hasSandbox }: { work: Work; hasSandbox: boolean }) {
  const [last] = work.attempts;
  // Like in every list: of several attempts the best mark counts.
  const [best] = [...work.attempts].sort(byBestMark);
  const marks = best?.marks ?? null;
  const left = Math.max(0, work.maxAttempts - work.attempts.length);
  const note = useCelebration<HTMLSpanElement>("handedIn", last !== undefined);
  return (
    <div
      className={`${PAGE} flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10`}
    >
      <div className="contents min-w-0 lg:block">
        <Head work={work} />
        {last ? (
          <div className="order-3">
            {marks && best ? (
              <Mark marks={marks} words={best.words} mentor={work.mentor} />
            ) : (
              <WithMentor ref={note} mentor={work.mentor} last={last} />
            )}
            <TestResults submissionId={last.id} />
            <YourWork work={work} attempt={last} hasSandbox={hasSandbox} />
            <TheTask work={work} />
            {work.next && (
              <Section title="Next to do">
                <Rows>
                  <ToDoRow item={work.next} course={work.course} primary />
                </Rows>
              </Section>
            )}
          </div>
        ) : (
          <div className="order-3">
            <Brief work={work} />
          </div>
        )}
      </div>
      <aside className="contents lg:block">
        {last ? (
          <div className="order-4 max-lg:mt-8">
            {left > 0 && (
              <TryAgainPanel work={work} left={left} hasSandbox={hasSandbox} />
            )}
            {work.attempts.length > 1 && (
              <Panel title="Handed in" className="mb-4">
                <Facts
                  items={work.attempts.map(({ handedInAt, marks: own }, i) => ({
                    name: `${capital(dayName(handedInAt))}, ${timeOfDay(handedInAt)}`,
                    value: own
                      ? own.maxScore
                        ? `${own.score} of ${own.maxScore}`
                        : own.score
                      : i === 0
                        ? "Latest"
                        : "",
                  }))}
                />
              </Panel>
            )}
            {work.mentor && (
              <Mentor
                mentor={work.mentor}
                title={marks ? "Want to know more?" : "Something to add?"}
              />
            )}
            {work.alsoWaiting.length > 0 && <AlsoWaiting work={work} />}
          </div>
        ) : (
          <>
            <div className="order-2 max-lg:mb-7">
              <HandInPanel work={work} hasSandbox={hasSandbox} />
            </div>
            {work.mentor && (
              <div className="order-4 mt-4 max-lg:mt-8">
                <Mentor
                  mentor={work.mentor}
                  title={
                    work.details || work.detailsJson
                      ? "Stuck?"
                      : "Not sure what to do?"
                  }
                />
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

function Head({ work: { title, course, class: cls } }: { work: Work }) {
  return (
    <header className="order-1 mb-5 flex items-start gap-3 md:mb-6 md:items-center md:gap-4">
      <SubjectLogo
        course={course.title}
        size={56}
        className="max-md:!size-11"
      />
      <div className="min-w-0">
        <h1 className="text-title max-md:text-[1.375rem]">{title}</h1>
        <Parts className="text-muted-foreground mt-0.5">
          {course.title}
          {cls?.number && (
            <Link
              href={classHref(course.id, cls.id)}
              className="underline-offset-4 hover:underline"
            >
              Class {cls.number}
            </Link>
          )}
        </Parts>
      </div>
    </header>
  );
}

/** The text of the instructor. Without one, the class is the place to start. */
function Brief({ work }: { work: Work }) {
  const { details, detailsJson, class: cls, course } = work;
  return (
    <>
      {details || detailsJson ? (
        <div data-slot="brief">
          <ContentPreview content={details ?? ""} jsonContent={detailsJson} />
        </div>
      ) : (
        <Rows>
          <Row
            lead={
              <RowMark className="size-11">
                <FileText />
              </RowMark>
            }
            title="No written text"
            facts={
              cls
                ? `${cls.number ? `Class ${cls.number}` : classTitle(cls.title)} is the best place to start.`
                : "Your mentor can tell you what to do."
            }
          >
            {cls?.hasRecording && (
              <Button asChild variant="secondary">
                <Link href={classHref(course.id, cls.id)}>
                  <Play className="fill-current" />
                  Watch
                </Link>
              </Button>
            )}
          </Row>
        </Rows>
      )}
      <Files work={work} />
    </>
  );
}

const hostOf = (link: string) => {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
};

function Files({ work: { link, class: cls, course } }: { work: Work }) {
  const host = link && hostOf(link);
  if (!host && !cls) return null;
  const row =
    "group flex items-center gap-3 py-3.25 underline-offset-4 hover:underline";
  return (
    <Section title="Files">
      <ul className="divide-line divide-y text-[0.96875rem]">
        {link && host && (
          <li>
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className={row}
            >
              <ExternalLink className="size-4.5 shrink-0" aria-hidden />
              <b className="min-w-0 flex-1 font-semibold">
                Link to the assignment
              </b>
              <span className="text-muted-foreground text-small shrink-0">
                {host}
              </span>
            </a>
          </li>
        )}
        {cls && (
          <li>
            <Link href={classHref(course.id, cls.id)} className={row}>
              <Play className="size-4.5 shrink-0" aria-hidden />
              <b className="min-w-0 flex-1 font-semibold">
                {cls.number && numberInTitle(cls.title) === null
                  ? `Class ${cls.number}: ${cls.title}`
                  : classTitle(cls.title)}
              </b>
              <span className="text-muted-foreground text-small shrink-0">
                {capital(dayName(cls.heldAt))}
              </span>
            </Link>
          </li>
        )}
      </ul>
    </Section>
  );
}

/** After handing in, the text is one click away and does not push the rest. */
function TheTask({ work }: { work: Work }) {
  if (!work.details && !work.detailsJson) return null;
  return (
    <details className="group mt-9">
      <summary className="text-section flex w-fit cursor-pointer list-none items-center gap-2 rounded-lg [&::-webkit-details-marker]:hidden">
        The assignment
        <ChevronDown
          className="text-muted-foreground size-4.5 transition-transform duration-150 group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="mt-3">
        <Brief work={work} />
      </div>
    </details>
  );
}

function WithMentor({
  ref,
  mentor,
  last,
}: {
  ref: React.Ref<HTMLSpanElement>;
  mentor: Work["mentor"];
  last: Attempt;
}) {
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel flex items-start gap-3.5 px-4 py-4.5 md:items-center md:gap-4.5 md:px-6 md:py-5.5"
    >
      <span ref={ref} className="relative shrink-0 leading-none">
        {mentor ? (
          <PersonAvatar accountId={mentor.id} src={mentor.image} size={56} />
        ) : (
          <RowMark className="bg-track text-foreground size-14">
            <Check />
          </RowMark>
        )}
      </span>
      <div>
        <h2 className="text-xl leading-tight font-[650] tracking-[-0.025em]">
          {mentor ? `${mentor.name} has your work` : "Handed in"}
        </h2>
        <p className="text-muted-foreground mt-0.75">
          Handed in {onDay(last.handedInAt)}. You get a notice when it is
          marked.
        </p>
      </div>
    </section>
  );
}

function Mark({
  marks: { score, maxScore, at, by, tests, mentor: fromMentor },
  words,
  mentor,
}: {
  marks: Marks;
  words: string[];
  mentor: Work["mentor"];
}) {
  const parts = [
    { name: "Tests", marks: tests },
    { name: "Mentor", marks: fromMentor },
  ].flatMap(({ name, marks }) => (marks ? [{ name, ...marks }] : []));
  // Older marks have no name with them.
  const person = by ?? mentor;
  return (
    <>
      <section
        aria-label="Your mark"
        className="grid items-center gap-x-6 gap-y-3 pt-1 md:grid-cols-[9.375rem_minmax(0,1fr)]"
      >
        <p className="text-muted-foreground flex items-baseline gap-2 text-base">
          <b className="text-foreground text-[1.625rem] leading-tight font-[650] tracking-[-0.035em]">
            {score}
          </b>
          {maxScore ? `of ${maxScore}` : score === 1 ? "point" : "points"}
        </p>
        {parts.length > 1 ? (
          <ul>
            {parts.map(({ name, score: own, maxScore: of }) => (
              <li
                key={name}
                className="grid grid-cols-[4rem_minmax(0,1fr)_4.5rem] items-center gap-3.5 py-1.25 text-[0.90625rem]"
              >
                {name}
                <Progress value={own} max={of ?? own} label={name} />
                <b className="text-right font-semibold">
                  {of ? `${own} of ${of}` : own}
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-3 leading-[1.35]">
            {fromMentor && by && (
              <PersonAvatar accountId={by.id} src={by.image} size={44} />
            )}
            <p>
              <b className="block font-semibold">
                {!fromMentor
                  ? "Marked by the tests"
                  : by
                    ? `Marked by ${by.name}`
                    : "Marked"}
              </b>
              {at && (
                <span className="text-muted-foreground block text-[0.84375rem]">
                  {capital(dayName(at))}
                </span>
              )}
            </p>
          </div>
        )}
      </section>
      {words.map((text) => (
        <figure
          key={text}
          data-slot="panel"
          className="bg-panel rounded-box mt-5 flex gap-4 p-4 md:px-5.5 md:py-5"
        >
          {person && (
            <PersonAvatar accountId={person.id} src={person.image} size={44} />
          )}
          <div className="min-w-0">
            <blockquote className="text-base leading-normal font-medium tracking-[-0.01em] break-words whitespace-pre-line">
              {text}
            </blockquote>
            <figcaption className="text-muted-foreground text-small mt-1.5">
              {[person?.name, at && dayName(at)].filter(Boolean).join(", ")}
            </figcaption>
          </div>
        </figure>
      ))}
    </>
  );
}

function Mentor({
  mentor: { id, name, image },
  title,
}: {
  mentor: NonNullable<Work["mentor"]>;
  title: string;
}) {
  return (
    <Panel title={title}>
      <div className="mt-3 mb-3.5 flex items-center gap-3 leading-[1.35]">
        <PersonAvatar accountId={id} src={image} size={40} />
        <p className="min-w-0">
          <b className="block truncate font-semibold">{name}</b>
          <span className="text-muted-foreground block text-[0.84375rem]">
            Your mentor
          </span>
        </p>
      </div>
      <MessageButton userId={id} name={name} wide />
    </Panel>
  );
}

const AlsoWaiting = ({ work: { alsoWaiting } }: { work: Work }) => (
  <Panel title="Also with your mentor" className="mt-4">
    <ul>
      {alsoWaiting.map(({ id, title, handedInAt }) => (
        <li key={id} className="py-1.5 text-[0.90625rem] leading-[1.35]">
          <Link
            href={`/assignments/detail?id=${id}`}
            className="block font-semibold underline-offset-4 hover:underline"
          >
            {title}
          </Link>
          {handedInAt && (
            <span className="text-muted-foreground text-[0.84375rem]">
              Since {dayName(handedInAt)}
            </span>
          )}
        </li>
      ))}
    </ul>
  </Panel>
);
