"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ClipboardCheck,
  Clock,
  Eye,
  Lock,
  Maximize,
  Minus,
  Monitor,
  RotateCcw,
  Smartphone,
  Timer,
  Wifi,
  WifiOff,
} from "lucide-react";

import { MessageButton } from "@/components/learn/MessageButton";
import { useHeading } from "@/components/shell/heading";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { formatMark } from "@tutly/utils/papers";

import { AnswerList } from "./AnswerList";
import { deviceKeeper } from "./on-device";
import { noticedFacts } from "./record";
import { Score } from "./Score";
import { lateFrom } from "./session";
import { fillScreen, pressedStart } from "./start";
import { TestRecord, WhoSees } from "./TestRecord";
import { atMoment, fromTo, minutesWords, moment, timeRule } from "./words";

type Front = RouterOutputs["papers"]["front"];
type Result = NonNullable<RouterOutputs["papers"]["myResult"]>;

const HOME = "/assignments";
const PAGE = "mx-auto max-w-[73.5rem]";
const GRID =
  "flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start lg:gap-10";
const HOUR = 60 * 60_000;
const BACK_IN_MS = 30_000;

/** Asks again when the test opens or ends, so nobody has to reload. */
function useNextMoment(front: Front | undefined, refetch: () => unknown) {
  const again = useRef(refetch);
  useEffect(() => {
    again.current = refetch;
  });
  const next =
    front &&
    {
      soon: front.opensAt,
      open: front.closesAt,
      writing: front.endsAt,
      handedIn: null,
      missed: null,
    }[front.stage];
  const wait = front && next ? next.getTime() - front.now.getTime() : null;
  const asked = front?.now.getTime();
  useEffect(() => {
    if (wait === null) return;
    const timer = setTimeout(
      () => void again.current(),
      Math.min(Math.max(wait, 0) + 1_000, HOUR),
    );
    return () => clearTimeout(timer);
  }, [wait, asked]);
}

/** Answers that a closed or crashed page left on this device. */
function useLeftBehind(
  { id, stage }: Pick<Front, "id" | "stage">,
  userId: string,
  onSent: () => unknown,
) {
  const { client } = api.useUtils();
  const done = useRef(onSent);
  useEffect(() => {
    done.current = onSent;
  });
  useEffect(() => {
    if (stage !== "handedIn") return;
    const keeper = deviceKeeper(id, userId);
    let isGone = false;
    const send = () => {
      const unsent = keeper.read();
      if (!unsent) return;
      if (Object.keys(unsent.answers).length === 0) return keeper.write(null);
      client.papers.sendLate
        .mutate({ sittingId: unsent.sittingId, ...lateFrom(unsent) })
        .then(() => {
          keeper.write(null);
          if (!isGone) void done.current();
        })
        // Still kept, and sent when the internet is back.
        .catch(() => undefined);
    };
    send();
    window.addEventListener("online", send);
    return () => {
      isGone = true;
      window.removeEventListener("online", send);
    };
  }, [client, id, stage, userId]);
}

export default function TestPage({
  testId,
  userId,
}: {
  testId: string;
  userId: string;
}) {
  useHeading("Assignments", HOME);
  const front = api.papers.front.useQuery(
    { testId },
    {
      // Somebody who handed in by mistake may be let back in.
      refetchInterval: ({ state: { data } }) =>
        data?.stage === "handedIn" &&
        data.now.getTime() < data.closesAt.getTime() + HOUR / 2
          ? BACK_IN_MS
          : false,
    },
  );
  const { data, isError, error, refetch } = front;
  useNextMoment(data, refetch);
  if (data) return <Loaded front={data} userId={userId} refetch={refetch} />;
  if (!isError) return <TestSkeleton />;
  return error.data?.code === "NOT_FOUND" ? (
    <div className={PAGE}>
      <p className="text-muted-foreground mb-4">
        This test is not there any more, or it is not meant for you.
      </p>
      <Button asChild variant="secondary">
        <Link href={HOME}>All assignments</Link>
      </Button>
    </div>
  ) : (
    <LoadError onRetry={() => void refetch()} className={PAGE} />
  );
}

export const TestSkeleton = () => (
  <div className={PAGE} aria-hidden>
    <div className="mb-8 flex items-center gap-4">
      <Skeleton className="rounded-box size-14 max-md:size-11" />
      <div className="grid gap-2">
        <Skeleton className="h-6 w-52" />
        <Skeleton className="h-4 w-40" />
      </div>
    </div>
    <div className={GRID}>
      <div className="grid gap-4 max-lg:order-2">
        <Skeleton className="h-6 w-36" />
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-12" />
        ))}
      </div>
      <Skeleton className="rounded-panel h-64 max-lg:order-1 max-lg:mb-7" />
    </div>
  </div>
);

function Loaded({
  front,
  userId,
  refetch,
}: {
  front: Front;
  userId: string;
  refetch: () => unknown;
}) {
  useLeftBehind(front, userId, refetch);
  const { title, course, teacher, stage } = front;
  const isOver = stage === "handedIn";
  const result = api.papers.myResult.useQuery(
    { testId: front.id },
    { enabled: isOver },
  );
  return (
    <div className={PAGE}>
      <header className="mb-7 flex items-start gap-3.5 md:mb-8 md:items-center md:gap-4">
        <span className="bg-soft rounded-box grid size-14 shrink-0 place-items-center">
          <Timer className="size-6.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-title">{title}</h1>
          <Parts className="text-muted-foreground mt-0.5">
            {course.title}
            {teacher.name}
          </Parts>
        </div>
      </header>
      {!isOver ? (
        <Before front={front} refetch={refetch} />
      ) : result.isLoading ? (
        <Skeleton className="rounded-panel h-28 lg:mr-88" />
      ) : (
        <Afterwards front={front} result={result.data ?? null} />
      )}
    </div>
  );
}

/** One thing to know, and what to do about it. */
function Say({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel flex flex-wrap items-start gap-3.5 px-4 py-4.5 md:flex-nowrap md:items-center md:gap-4.5 md:px-6 md:py-5.5"
    >
      <span className="bg-track grid size-11 shrink-0 place-items-center rounded-full md:size-13 [&_svg]:size-5">
        {icon}
      </span>
      <div className="min-w-[70%] flex-1 md:min-w-0">
        <h2 className="text-xl leading-tight font-[650] tracking-[-0.025em]">
          {title}
        </h2>
        <p className="text-muted-foreground mt-0.75">{children}</p>
      </div>
      {action && (
        <div className="max-md:w-full [&_button]:max-md:w-full">{action}</div>
      )}
    </section>
  );
}

function Rule({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <li className="flex items-start gap-3 py-3.25 md:gap-3.5">
      <RowMark className="size-11">{icon}</RowMark>
      <div className="min-w-0 flex-1 pt-px">
        <p className="text-item">{title}</p>
        <p className="text-muted-foreground text-small leading-[1.45]">
          {text}
        </p>
      </div>
    </li>
  );
}

/** Only what is switched on, each with what it means. */
function rulesOf(front: Front) {
  const { hasMinus, hasCode, watch } = front;
  return [
    { icon: <Clock />, ...timeRule(front) },
    hasMinus
      ? {
          icon: <Minus />,
          title: "Some wrong choices cost marks",
          text: "How much stands beside the question. An empty one costs nothing.",
        }
      : {
          icon: <Check />,
          title: "Nothing is taken away for a wrong choice",
          text: "Try every question. You can go back to each one.",
        },
    ...(watch.oneDevice
      ? [
          {
            icon: <Smartphone />,
            title: "One device",
            text: hasCode
              ? "Code is easier on a computer, so start there if you have one. To change later, ask whoever runs the test."
              : "If yours stops, whoever runs the test lets you go on with another one.",
          },
        ]
      : hasCode
        ? [
            {
              icon: <Monitor />,
              title: "Code is easier on a computer",
              text: "You can start here and go on there.",
            },
          ]
        : []),
    ...(watch.oneNetwork
      ? [
          {
            icon: <Wifi />,
            title: "Only in the network of the college",
            text: "Connect to its Wi-Fi before you start.",
          },
        ]
      : []),
    {
      icon: <WifiOff />,
      title: "The internet may fail",
      text: "Keep writing, everything stays on this device and is sent later.",
    },
  ];
}

function noticedOf({ watch }: Front) {
  return [
    ...(watch.leaving
      ? [
          {
            icon: <Eye />,
            title: "Leaving this window, and for how long",
            text: "Close messages and other pages before you start.",
          },
        ]
      : []),
    ...(watch.fullScreen
      ? [
          {
            icon: <Maximize />,
            title: "Leaving the whole screen",
            text: "The test fills it from the start, and one button brings you back.",
          },
        ]
      : []),
    {
      icon: <ClipboardCheck />,
      title: "Pasting text",
      text: watch.noPaste
        ? "It is blocked, and that you tried is noted."
        : "It is allowed, and how many letters is noted.",
    },
    {
      icon: <Smartphone />,
      title: "When you open it, and on what",
      text: "Opening it again, another device and time without internet are noted too.",
    },
  ];
}

const PartsPanel = ({ parts }: Pick<Front, "parts">) =>
  parts.length > 1 && (
    <Panel title="Parts" className="mt-4 max-lg:order-3 max-lg:mt-8">
      <Facts
        items={parts.map(({ title, questions, marks }, index) => ({
          name: `${title ?? `Part ${index + 1}`}, ${questions}`,
          value: `${formatMark(marks)} ${marks === 100 ? "mark" : "marks"}`,
        }))}
      />
    </Panel>
  );

function StartPanel({ front }: { front: Front }) {
  const router = useRouter();
  const { id, stage, opensAt, closesAt, startedAt, endsAt, now, watch } = front;
  const minutes =
    stage === "writing" && startedAt && endsAt
      ? Math.round((endsAt.getTime() - startedAt.getTime()) / 60_000)
      : front.minutes;
  const start = () => {
    pressedStart(id);
    if (watch.fullScreen) fillScreen();
    router.push(`/tests/write?id=${id}`);
  };
  const isRunning = stage === "writing";
  const facts = [
    ...(stage === "soon"
      ? [{ name: "Closes", value: moment(closesAt, opensAt) }]
      : []),
    { name: "Questions", value: front.questions },
    { name: "Marks", value: formatMark(front.marks) },
    ...(minutes === null
      ? []
      : [{ name: "Your time", value: minutesWords(minutes) }]),
  ];
  const canStart = front.isInNetwork && (isRunning || stage === "open");
  return (
    <Panel
      title={
        isRunning
          ? "Your test is running"
          : stage === "soon"
            ? moment(opensAt, now)
            : stage === "missed"
              ? moment(opensAt, now)
              : `Open until ${moment(closesAt, now)}`
      }
    >
      <Facts items={facts} />
      {canStart && (
        <>
          <Button onClick={start} className="mt-3.5 h-11.5 w-full">
            {isRunning ? "Go on writing" : "Start"}
          </Button>
          <p className="text-muted-foreground text-small mt-2.5 text-center">
            {isRunning
              ? `It ends ${atMoment(front.endsAt!, now)}.`
              : "The clock starts when you press it."}
          </p>
        </>
      )}
      {stage === "soon" && (
        <p className="text-muted-foreground text-small mt-2.5 text-center">
          You can start it here then.
        </p>
      )}
    </Panel>
  );
}

function Before({ front, refetch }: { front: Front; refetch: () => unknown }) {
  const { stage, teacher, opensAt, closesAt, now, isInNetwork } = front;
  const [isAsking, setIsAsking] = useState(false);
  const isMissed = stage === "missed";
  const isOutside = !isInNetwork && (stage === "open" || stage === "writing");
  const rules = rulesOf(front);
  return (
    <div className={GRID}>
      <div className="contents min-w-0 lg:block">
        <div className="max-lg:order-2 [&>section:first-child]:mt-0">
          {isMissed && (
            <Say
              icon={<Lock />}
              title="This test is closed"
              action={<MessageButton userId={teacher.id} name={teacher.name} />}
            >
              It was open {fromTo(opensAt, closesAt, now)}, and you did not
              start it. If something came up, tell {teacher.name}.
            </Say>
          )}
          {isOutside && (
            <Say
              icon={<WifiOff />}
              title="You are not in the network of the college"
              action={
                <Button
                  disabled={isAsking}
                  onClick={() => {
                    setIsAsking(true);
                    void Promise.resolve(refetch()).finally(() =>
                      setIsAsking(false),
                    );
                  }}
                >
                  <RotateCcw />
                  Try again
                </Button>
              }
            >
              This test works only there. Connect to its Wi-Fi, then try again.
              If you are there already, tell {teacher.name}.
            </Say>
          )}
          {!isMissed && (
            <>
              {front.details && (
                <p className="mb-7 whitespace-pre-line">{front.details}</p>
              )}
              <Section title="Before you start">
                <Rows>
                  {rules.map((rule) => (
                    <Rule key={rule.title} {...rule} />
                  ))}
                </Rows>
              </Section>
              <Section title="What is noticed">
                <Rows>
                  {noticedOf(front).map((rule) => (
                    <Rule key={rule.title} {...rule} />
                  ))}
                </Rows>
                <WhoSees>
                  {teacher.name} sees this list, and so do you. A person decides
                  what it means. It is deleted after {front.recordDays} days.
                </WhoSees>
              </Section>
            </>
          )}
        </div>
      </div>
      <aside className="contents lg:block">
        <div className="max-lg:order-1 max-lg:mb-7">
          <StartPanel front={front} />
        </div>
        {!isMissed && <PartsPanel parts={front.parts} />}
      </aside>
    </div>
  );
}

const count = (value: number, one: string) =>
  `${value} ${value === 1 ? one : `${one}s`}`;

function handedInTitle({ handedIn, now }: Front) {
  const { by, at, teacher } = handedIn!;
  const when = atMoment(at, now);
  return by === "teacher"
    ? `${teacher ?? "Your teacher"} ended it ${when}`
    : `Handed in ${when}`;
}

function handedInText({ late, teacher }: Front) {
  const marks = `The marks come when ${teacher.name} has read all tests, and you get a notice.`;
  if (!late) return `Everything has arrived. ${marks}`;
  const isOne = late.answers === 1;
  const came = `${count(late.answers, "answer")} from the time without internet arrived later.`;
  if (late.isCounted === null)
    return `${came} ${teacher.name} decides whether ${isOne ? "it counts" : "they count"}, and you get a notice.`;
  return `${came} ${late.isCounted ? `${isOne ? "It counts" : "They count"} too.` : `${isOne ? "It does" : "They do"} not count.`} ${marks}`;
}

const dayOf = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "long",
});

function Afterwards({
  front,
  result,
}: {
  front: Front;
  result: Result | null;
}) {
  const router = useRouter();
  const { handedIn, late, startedAt, teacher, closesAt, recordDays } = front;
  const record = front.record ?? [];
  const { answered, questions, at } = handedIn!;
  const used = startedAt
    ? Math.max(1, Math.round((at.getTime() - startedAt.getTime()) / 60_000))
    : null;
  const deletedOn = new Date(closesAt.getTime() + recordDays * 24 * HOUR);
  const answers = result?.questions ?? null;
  const noticed = noticedFacts(record);
  return (
    <div className={GRID}>
      <div className="contents min-w-0 lg:block">
        <div className="max-lg:order-2">
          {result ? (
            <Score {...result} />
          ) : (
            <Say
              icon={late?.isCounted === null ? <Clock /> : <Check />}
              title={handedInTitle(front)}
            >
              {handedInText(front)}
            </Say>
          )}
          {answers ? (
            <AnswerList
              questions={answers}
              teacher={teacher}
              onOpenCode={(id) => router.push(`/exercises/solve?id=${id}`)}
            />
          ) : (
            <Section title="What was noticed">
              {record.length > 0 ? (
                <>
                  <TestRecord entries={record} />
                  <WhoSees>
                    {teacher.name} sees the same list. It is deleted on{" "}
                    {dayOf.format(deletedOn)}.
                  </WhoSees>
                </>
              ) : (
                <p className="text-muted-foreground">
                  It was deleted after {recordDays} days.
                </p>
              )}
            </Section>
          )}
        </div>
      </div>
      <aside className="contents lg:block">
        <Panel title="Your test" className="max-lg:order-1 max-lg:mb-7">
          <Facts
            items={[
              {
                name: "Answered",
                value: <OutOf value={answered} of={questions} />,
              },
              ...(late ? [{ name: "Arrived later", value: late.answers }] : []),
              ...(used === null
                ? []
                : [{ name: "Time used", value: minutesWords(used) }]),
            ]}
          />
          {result && !answers && (
            <p className="text-muted-foreground text-small mt-2.5 text-center">
              The answers are not shown yet.
            </p>
          )}
        </Panel>
        {answers
          ? noticed.length > 0 && (
              <Panel
                title="What was noticed"
                className="mt-4 max-lg:order-3 max-lg:mt-8"
              >
                <Facts items={noticed} />
              </Panel>
            )
          : !result && <PartsPanel parts={front.parts} />}
      </aside>
    </div>
  );
}
