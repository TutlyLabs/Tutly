"use client";

import Link from "next/link";
import { Check, Timer } from "lucide-react";

import { plural } from "@/lib/plural";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { formatMark } from "@tutly/utils/papers";

import { atTime } from "./frame";
import { minutesWords, moment } from "./words";

type Test = RouterOutputs["papers"]["mine"][number];

const isAhead = ({ stage }: Test) =>
  stage === "soon" || stage === "open" || stage === "writing";

function standing(test: Test, now: Date) {
  const { stage, opensAt, closesAt, endsAt, total, marks } = test;
  switch (stage) {
    case "writing":
      return { when: `Ends at ${atTime(endsAt ?? closesAt)}`, action: "Go on" };
    case "open":
      return { when: `Open until ${moment(closesAt, now)}`, action: "Open" };
    case "soon":
      return { when: moment(opensAt, now) };
    case "missed":
      return { when: "You were not there" };
    case "handedIn":
      return {
        when:
          total === null
            ? "Handed in"
            : `${formatMark(total)} of ${formatMark(marks)}`,
      };
  }
}

/**
 * The tests of a student: what is still to come, or what is over. Without one
 * there is nothing to see, also when they could not be loaded.
 */
export function StudentTests({
  which,
  className,
}: {
  which: "ahead" | "over";
  className?: string;
}) {
  const { data = [] } = api.papers.mine.useQuery(
    {},
    // One that is planned opens while the page is.
    { refetchInterval: 60_000 },
  );
  const tests = data.filter((test) => isAhead(test) === (which === "ahead"));
  if (tests.length === 0) return null;
  const now = new Date();
  const isMixed = new Set(data.map(({ course }) => course.id)).size > 1;
  return (
    <Section
      title={which === "ahead" ? "Tests" : "Tests you wrote"}
      className={className}
    >
      <Rows>
        {tests.map((test) => {
          const { id, title, course, questions, minutes, stage } = test;
          const { when, action } = standing(test, now);
          return (
            <Row
              key={id}
              className="relative"
              lead={
                <RowMark>
                  {stage === "handedIn" ? <Check /> : <Timer />}
                </RowMark>
              }
              title={
                <Link
                  href={`/tests/detail?id=${id}`}
                  className="underline-offset-4 after:absolute after:inset-0 hover:underline"
                >
                  {title}
                </Link>
              }
              facts={[
                isMixed && course.title,
                plural(questions, "question"),
                minutes !== null && minutesWords(minutes),
              ].filter(Boolean)}
              below={
                <p className="text-small mt-0.5 font-medium md:hidden">
                  {when}
                </p>
              }
            >
              <b className="text-item text-right max-md:hidden">{when}</b>
              {action && (
                <Button asChild className="relative z-1">
                  <Link
                    href={
                      stage === "writing"
                        ? `/tests/write?id=${id}`
                        : `/tests/detail?id=${id}`
                    }
                    aria-label={`${action}: ${title}`}
                  >
                    {action}
                  </Link>
                </Button>
              )}
            </Row>
          );
        })}
      </Rows>
    </Section>
  );
}
