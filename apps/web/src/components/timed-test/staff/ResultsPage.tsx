"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { formatMark } from "@tutly/utils/papers";

import type { Results } from "./results";
import { ALL_TESTS, resultsHref } from "../setup/links";
import { Numbers } from "./Numbers";
import {
  CountAgain,
  NotesPanel,
  OneQuestion,
  QuestionTable,
} from "./QuestionResults";
import { ReadTexts } from "./ReadTexts";
import { AbsentPanel, ReleasePanel } from "./ReleasePanel";
import { StudentResult } from "./StudentResult";
import { StudentTable } from "./StudentTable";

type Tab = "students" | "questions" | "read";

const PAGE = "mx-auto max-w-[73.5rem]";
const isTab = (name: string | null): name is Tab =>
  name === "students" || name === "questions" || name === "read";

function DownloadMarks({ results }: { results: Results }) {
  const [isBusy, setIsBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      disabled={isBusy}
      onClick={async () => {
        setIsBusy(true);
        try {
          const { downloadMarks } = await import("../marks-file");
          await downloadMarks(results);
        } catch (error) {
          toast.failed("make the file", error);
        } finally {
          setIsBusy(false);
        }
      }}
    >
      <Download />
      Download
    </Button>
  );
}

/** After the test: marks, questions, texts to read, and the release. */
export default function ResultsPage({ testId }: { testId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { data, isError, error, refetch } = api.papers.results.useQuery({
    testId,
  });
  const wanted = params.get("tab");
  const tab: Tab = isTab(wanted) ? wanted : "students";
  const student = params.get("student");
  const item = params.get("item");
  const question = data?.questions.find((one) => one.item === item);
  const here = resultsHref(testId);
  useHeading(
    data?.title ?? "Test",
    student ? here : question ? `${here}&tab=questions` : ALL_TESTS,
  );
  if (!data)
    return isError ? (
      error.data?.code === "NOT_FOUND" ? (
        <EmptyState
          thing="hourglass"
          title="There are no results to see"
          className={PAGE}
        >
          The test is still a draft, or it belongs to another course.
        </EmptyState>
      ) : (
        <LoadError onRetry={() => void refetch()} className={PAGE} />
      )
    ) : (
      <div aria-hidden className={`${PAGE} grid gap-5`}>
        <Skeleton className="rounded-panel h-24" />
        <Skeleton className="h-10 w-80 rounded-full" />
        {[0, 1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-12" />
        ))}
      </div>
    );

  const changed = () => void refetch();
  if (student)
    return (
      <div className={PAGE}>
        <StudentResult
          key={student}
          testId={testId}
          username={student}
          isMentor={data.isMentor}
          onChanged={changed}
        />
      </div>
    );

  const { handedIn, absent, unread, average, max, rows, questions } = data;
  const show = (name: Tab) => router.replace(`${here}&tab=${name}`);
  const isWhole = tab !== "read" && !question;
  return (
    <div className={PAGE}>
      {isWhole && (
        <div className="mb-7">
          <Numbers
            items={[
              { value: data.writing, words: "are still writing" },
              { value: handedIn, words: "handed in" },
              { value: absent, words: "were not there" },
              ...(average === null
                ? []
                : [
                    {
                      value: formatMark(average),
                      words: `of ${formatMark(max)} on average`,
                    },
                  ]),
              {
                value: unread,
                words: unread === 1 ? "text to read" : "texts to read",
              },
            ]
              .filter(({ value }) => value !== 0)
              .slice(0, 4)}
          />
        </div>
      )}
      <div className="mb-5.5 flex flex-wrap items-center justify-between gap-3">
        <TabRow<Tab>
          label="Results"
          value={question ? "questions" : tab}
          tabs={[
            { name: "students", label: "Students", count: rows.length },
            { name: "questions", label: "Questions", count: questions.length },
            { name: "read", label: "To read", count: unread || undefined },
          ]}
          onChange={show}
        />
        {tab !== "read" && handedIn > 0 && <DownloadMarks results={data} />}
      </div>
      {tab === "read" ? (
        <ReadTexts
          testId={testId}
          results={data}
          onChanged={changed}
          onDone={() => show("students")}
        />
      ) : question ? (
        <OneQuestion
          key={question.item}
          testId={testId}
          results={data}
          question={question}
          onDone={changed}
        />
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start lg:gap-7.5">
          <div className="min-w-0">
            {tab === "students" ? (
              <StudentTable
                results={data}
                onOpen={(username) =>
                  router.push(`${here}&student=${encodeURIComponent(username)}`)
                }
              />
            ) : (
              <>
                <QuestionTable
                  results={data}
                  onOpen={(id) =>
                    router.push(`${here}&tab=questions&item=${id}`)
                  }
                />
                {!data.isMentor && handedIn > 0 && (
                  <CountAgain testId={testId} onDone={changed} />
                )}
              </>
            )}
          </div>
          <aside className="grid gap-4 max-lg:mt-8">
            <ReleasePanel
              testId={testId}
              results={data}
              onRead={() => show("read")}
              onDone={changed}
            />
            {tab === "questions"
              ? questions.some(({ note }) => note !== null) && <NotesPanel />
              : absent > 0 &&
                data.writing === 0 &&
                !data.isMentor && (
                  <AbsentPanel testId={testId} absent={absent} />
                )}
          </aside>
        </div>
      )}
    </div>
  );
}
