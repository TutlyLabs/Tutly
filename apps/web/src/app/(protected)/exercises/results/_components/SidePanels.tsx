import { useState } from "react";
import Link from "next/link";
import { Download, MessageCircle, RotateCw } from "lucide-react";

import { plural } from "@/lib/plural";
import { saveCsvFile } from "@/lib/save-csv";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { toast } from "@tutly/ui/toast";

import {
  averages,
  explainText,
  FAILS,
  isIn,
  marksRows,
  missingText,
  namesOf,
  resultsHref,
  type Failing,
  type Results,
} from "../_lib/results";
import { WriteDialog } from "./WriteDialog";

const WIDE = "mt-3.5 w-full";
const solveLink = (id: string) =>
  `${window.location.origin}/exercises/solve?id=${id}`;

/** Tests that were changed after somebody had handed in. */
export function ChangedTests({ results }: { results: Results }) {
  const utils = api.useUtils();
  const { count, neverRan, isRunning } = results.outdated;
  const again = api.exercises.runAgain.useMutation({
    onSuccess: () => utils.exercises.howItWent.invalidate({ id: results.id }),
  });
  const run = (): void =>
    again.mutate(
      { id: results.id },
      {
        onError: (error) => toast.failed("run the hand-ins again", error, run),
      },
    );
  if (isRunning)
    return (
      <Panel title="The hand-ins run again">
        <p className="text-muted-foreground" role="status">
          {count > 0
            ? `${count.toLocaleString("en-IN")} to go. You can leave this page.`
            : "The last ones are on their way."}
        </p>
      </Panel>
    );
  if (count === 0) return null;
  const isOnlyBroken = neverRan === count;
  return (
    <Panel
      title={
        isOnlyBroken
          ? `${plural(count, "hand-in")} never ran`
          : "The tests have changed"
      }
    >
      <p className="text-muted-foreground">
        {isOnlyBroken
          ? "Something on our side did not work, so they have no points yet."
          : `${plural(count, "hand-in")} ${count === 1 ? "was" : "were"} checked before that. All points stay as they are until you run them again.`}
      </p>
      <Button
        className={WIDE}
        disabled={again.isPending}
        onClick={run}
      >
        <RotateCw />
        {isOnlyBroken ? "Run them again" : "Run all hand-ins again"}
      </Button>
    </Panel>
  );
}

const FEW = 3;

export function MostFailAt({ results }: { results: Results }) {
  const { failing, doNotStart, students, title, course } = results;
  const [showsAll, setShowsAll] = useState(false);
  const [explained, setExplained] = useState<Failing | null>(null);
  const counted = students.filter(({ total }) => total !== null).length;
  if (counted === 0) return null;
  const [worst] = failing;
  const shown = showsAll ? failing : failing.slice(0, FEW);
  return (
    <Panel title="What most fail at">
      {!worst && doNotStart === 0 && (
        <p className="text-muted-foreground">
          Nothing. Every test passes for everybody who has handed in.
        </p>
      )}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
        {shown.map((test) => (
          <li key={test.id}>
            <div className="flex justify-between gap-3">
              <p className="text-item">Test {test.number}</p>
              <p className="shrink-0 text-[0.90625rem] font-semibold">
                <OutOf value={test.students} of={counted} />
              </p>
            </div>
            <p className="text-muted-foreground text-small truncate">
              {test.outcome && FAILS[test.outcome]}
              {test.input && (
                <>
                  , <span className="font-mono">{test.input}</span>
                </>
              )}
            </p>
            <Progress
              className="mt-1.75"
              value={test.students}
              max={counted}
              label={`Students who fail test ${test.number}`}
            />
          </li>
        ))}
      </ul>
      {failing.length > FEW && !showsAll && (
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground text-small mt-3 cursor-pointer font-medium"
          onClick={() => setShowsAll(true)}
        >
          {failing.length - FEW} more
        </button>
      )}
      {doNotStart > 0 && (
        <p className="text-muted-foreground mt-3.5">
          The code of {plural(doNotStart, "student")} does not start at all.
        </p>
      )}
      {worst && (
        <Button
          variant="secondary"
          className={WIDE}
          onClick={() => setExplained(worst)}
        >
          <MessageCircle />
          Explain test {worst.number} to everybody
        </Button>
      )}
      {explained && (
        <ExplainDialog
          courseId={course.id}
          title={`Explain test ${explained.number}`}
          text={explainText(title, explained, solveLink(results.id))}
          onClose={() => setExplained(null)}
        />
      )}
    </Panel>
  );
}

function ExplainDialog({
  courseId,
  ...dialog
}: {
  courseId: string;
  title: string;
  text: string;
  onClose: () => void;
}) {
  const { data: chat, isLoading } = api.chat.getCourseGroup.useQuery({
    courseId,
  });
  const send = api.chat.sendMessage.useMutation();
  if (isLoading) return null;
  return (
    <WriteDialog
      {...dialog}
      note={
        chat
          ? "Everybody in the course reads it in the chat of the course."
          : "You are not in a chat of this course. Copy the text and send it where your students read it."
      }
      sendLabel="Send to the course"
      onSend={
        chat
          ? (content, idempotencyKey) =>
              send.mutateAsync({
                groupId: chat.groupId,
                content,
                idempotencyKey,
              })
          : undefined
      }
    />
  );
}

export function HandedIn({ results }: { results: Results }) {
  const { id, students, title, points, tests, dueDate } = results;
  const [isWriting, setIsWriting] = useState(false);
  const write = api.exercises.writeToMissing.useMutation();
  const handedIn = students.filter(isIn.HANDED_IN).length;
  const missing = students.length - handedIn;
  const average = averages(students);
  if (students.length === 0) return null;
  return (
    <Panel title="Handed in">
      <Facts
        items={[
          {
            name: "Students",
            value: <OutOf value={handedIn} of={students.length} />,
          },
          ...(average.points === null
            ? []
            : [
                {
                  name: "Average",
                  value: <OutOf value={average.points} of={points} />,
                },
              ]),
          ...(average.handIns === null
            ? []
            : [{ name: "Hand-ins each", value: average.handIns }]),
        ]}
      />
      {missing > 0 && !results.isOnlyPractice && (
        <Button
          variant="secondary"
          className={WIDE}
          onClick={() => setIsWriting(true)}
        >
          Write to{" "}
          {handedIn === 0
            ? `all ${missing}`
            : missing === 1
              ? "the last one"
              : `the other ${missing}`}
        </Button>
      )}
      {handedIn > 0 && (
        <Button
          variant="secondary"
          className="mt-2 w-full"
          onClick={() =>
            saveCsvFile(`${title} marks`, marksRows(students, points, tests))
          }
        >
          <Download />
          Marks as a file
        </Button>
      )}
      {isWriting && (
        <WriteDialog
          title={`Write to ${plural(missing, "student")}`}
          note="Each one gets it as a message from you, and can answer."
          text={missingText(title, dueDate, solveLink(id))}
          sendLabel={`Send to ${missing}`}
          onSend={(text, idempotencyKey) =>
            write.mutateAsync({ id, text, idempotencyKey })
          }
          onClose={() => setIsWriting(false)}
        />
      )}
    </Panel>
  );
}

export function Similar({ id }: { id: string }) {
  const { data: groups } = api.exercises.similar.useQuery(
    { id },
    { staleTime: 5 * 60_000 },
  );
  if (!groups?.length) return null;
  return (
    <Panel title="Similar solutions">
      <ul className="text-muted-foreground grid grid-cols-[minmax(0,1fr)] gap-1.5">
        {groups.slice(0, FEW).map(({ students }) => (
          <li key={students[0]!.id} className="truncate">
            {namesOf(students)}
          </li>
        ))}
      </ul>
      {groups.length > FEW && (
        <p className="text-muted-foreground text-small mt-2">
          and {plural(groups.length - FEW, "more group", "more groups")}
        </p>
      )}
      <Button asChild variant="secondary" className={WIDE}>
        <Link href={resultsHref(id, { similar: "1" })}>
          Look at them side by side
        </Link>
      </Button>
    </Panel>
  );
}
