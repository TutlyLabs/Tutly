import Link from "next/link";
import { ArrowUp, Check, MessageCircle, Play } from "lucide-react";

import { AgendaDay } from "./AgendaDay";
import { classHref, markWords } from "./ClassRow";
import { byDay } from "@/lib/days";
import { capital } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Row, RowMark } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

type Item = RouterOutputs["home"]["lately"][number];

/** What happened in the last two weeks. Not there when nothing did. */
export function Lately({ courseId }: { courseId: string }) {
  const { data } = api.home.lately.useQuery({ courseId });
  if (!data?.length) return null;
  return <LatelyDays items={data.map((item) => ({ ...item, courseId }))} />;
}

export type LatelyItem = Item & { courseId: string };

export function LatelyDays({ items: all }: { items: LatelyItem[] }) {
  return (
    <Section title="Lately">
      <ol className="divide-line divide-y">
        {byDay(all, ({ at }) => at).map(({ day, items }) => (
          <AgendaDay key={day.toISOString()} day={day}>
            {items.map((item) => (
              <LatelyRow
                key={`${item.kind} ${item.at.toISOString()}`}
                {...rowOf(item, item.courseId)}
              />
            ))}
          </AgendaDay>
        ))}
      </ol>
    </Section>
  );
}

interface LatelyRowProps {
  icon: React.ComponentType;
  title: string;
  text: string | null;
  action?: string;
  href?: string;
}

function rowOf(item: Item, courseId: string): LatelyRowProps {
  switch (item.kind) {
    case "MARKED": {
      const { work, score, maxScore, by } = item;
      return {
        icon: Check,
        title: `${work.title} was marked`,
        text: [markWords(score, maxScore), by && `by ${by}`]
          .filter(Boolean)
          .join(", "),
        action: "Open",
        href: `/assignments/detail?id=${work.id}`,
      };
    }
    case "HANDED_IN": {
      const { work, tests, mark } = item;
      const passed =
        tests &&
        (tests.passed === tests.total
          ? "Every test passed"
          : `${tests.passed} of ${tests.total} tests passed`);
      const next = mark
        ? markWords(mark.score, mark.maxScore)
        : "with your mentor";
      return {
        icon: ArrowUp,
        title: `You handed in ${work.title}`,
        text: passed ? `${passed}, ${next}` : capital(next),
      };
    }
    case "CLASS": {
      const { id, title, number, hasRecording } = item.class;
      const isNamed = numberInTitle(title) === null;
      return {
        icon: Play,
        title: classTitle(title),
        text: isNamed && number ? `Class ${number}` : null,
        action: hasRecording ? "Watch" : "Open",
        href: classHref(courseId, id),
      };
    }
    case "WROTE":
      return {
        icon: MessageCircle,
        title: `${item.person.name} wrote to you`,
        text: item.text,
        action: "Answer",
        href: `/community?g=${item.groupId}`,
      };
    case "ANSWERED":
      return {
        icon: MessageCircle,
        title: `${item.person.name} answered your question`,
        text: item.text,
        action: "Open",
        href: `/doubts/${item.questionId}`,
      };
  }
}

function LatelyRow({ icon: Icon, title, text, action, href }: LatelyRowProps) {
  return (
    <Row
      lead={
        <RowMark>
          <Icon aria-hidden />
        </RowMark>
      }
      title={title}
      facts={text}
      className="border-0"
    >
      {href && (
        <Button asChild variant="secondary" className="max-md:h-9 max-md:px-4">
          <Link href={href} aria-label={`${action}: ${title}`}>
            {action}
          </Link>
        </Button>
      )}
    </Row>
  );
}
