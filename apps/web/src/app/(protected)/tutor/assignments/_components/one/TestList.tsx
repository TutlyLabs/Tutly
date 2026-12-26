"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CircleDashed, Eye, Lock, TriangleAlert } from "lucide-react";

import { GitTemplateSection } from "@/app/(protected)/assignments/_components/GitTemplateSection";
import { ShareBar } from "@/components/teach/ShareBar";
import { workFilesHref } from "@/components/teach/work-links";
import { plural } from "@/lib/plural";
import { capital } from "@/lib/when";
import { api } from "@/trpc/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";

import { TEST_ROW } from "./Results";
import type { StaffWorkPage } from "./StaffAssignment";

type Test = StaffWorkPage["tests"][number];

/** With this many hand-ins and no pass, the test itself may be wrong. */
const ENOUGH = 10;
const isSuspicious = ({ passed, total }: Test) =>
  passed === 0 && total >= ENOUGH;

export function TestList({
  work,
  canEdit,
}: {
  work: StaffWorkPage;
  canEdit: boolean;
}) {
  const { id, mode, tests, handedIn } = work;
  const hasFiles = mode === "SANDBOX";
  const suspicious = tests.filter(isSuspicious);
  const others = tests.filter((test) => !isSuspicious(test));
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div className="min-w-0 *:first:mt-0">
        {tests.length === 0 && (
          <EmptyState thing="memo" title="No tests yet">
            {canEdit && hasFiles
              ? "Add a file such as app.test.js to the starter code. Every hand-in is then checked on its own."
              : "The work is marked by a person."}
          </EmptyState>
        )}
        {suspicious.length > 0 && (
          <Section title="To check">
            <Rows>
              {suspicious.map((test) => (
                <Row
                  key={test.id}
                  lead={
                    <RowMark>
                      <TriangleAlert />
                    </RowMark>
                  }
                  title={capital(test.name)}
                  facts={`Nobody passes, ${test.total} tried. The test itself may be wrong.`}
                >
                  <Visibility isHidden={test.isHidden} />
                </Row>
              ))}
            </Rows>
          </Section>
        )}
        {others.length > 0 && (
          <Section title={suspicious.length > 0 ? "Working" : "Tests"}>
            <Rows>
              {others.map((test) => (
                <TestRow key={test.id} test={test} />
              ))}
            </Rows>
          </Section>
        )}
      </div>
      {canEdit && (
        <aside className="max-lg:mt-8">
          {(hasFiles || mode === "GIT") && (
            <Panel title="Starter code and tests">
              <p className="text-muted-foreground text-[0.90625rem]">
                {hasFiles
                  ? "Change the files that students start with, and the tests that check their work."
                  : "Students start from a repository with these files."}
              </p>
              {hasFiles ? (
                <Button asChild variant="secondary" className="mt-3.5 w-full">
                  <Link href={workFilesHref(id)}>Open the files</Link>
                </Button>
              ) : (
                <div className="mt-3.5">
                  <GitTemplateSection assignment={{ id }} />
                </div>
              )}
            </Panel>
          )}
          {tests.length > 0 && handedIn > 0 && (
            <RunAgain workId={id} handedIn={handedIn} />
          )}
        </aside>
      )}
    </div>
  );
}

function TestRow({ test: { name, isHidden, passed, total } }: { test: Test }) {
  const hasRun = total > 0;
  return (
    <Row
      className={hasRun ? TEST_ROW : undefined}
      lead={<RowMark>{hasRun ? <Check /> : <CircleDashed />}</RowMark>}
      title={capital(name)}
      facts={hasRun ? undefined : "Nobody has run it yet"}
    >
      {hasRun && (
        <ShareBar
          value={passed}
          max={total}
          label={`Pass ${name}`}
          className="max-md:ml-13 max-md:flex-1 md:w-37.5"
        />
      )}
      <Visibility isHidden={isHidden} />
    </Row>
  );
}

const Visibility = ({ isHidden }: { isHidden: boolean }) => (
  <span className="text-muted-foreground text-small flex w-20 shrink-0 items-center gap-1.75">
    {isHidden ? (
      <Lock aria-hidden className="size-4" />
    ) : (
      <Eye aria-hidden className="size-4" />
    )}
    {isHidden ? "Hidden" : "Visible"}
  </span>
);

/** After a test was changed, the old results no longer say much. */
function RunAgain({ workId, handedIn }: { workId: string; handedIn: number }) {
  const [isAsking, setAsking] = useState(false);
  const run = api.testRuns.rerunAllForAssignment.useMutation({
    onSuccess: ({ count }) =>
      toast.done(`${plural(count, "test run")} start soon`),
    onError: (error) => toast.failed("start the tests", error),
  });
  return (
    <Panel title="After a change" className="mt-4">
      <p className="text-muted-foreground text-[0.90625rem]">
        Run the tests again on everything that was handed in. Marks from the
        tests change with them.
      </p>
      <Button
        variant="secondary"
        className="mt-3.5 w-full"
        disabled={run.isPending}
        onClick={() => setAsking(true)}
      >
        Run them again
      </Button>
      <AlertDialog open={isAsking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Run the tests again?</AlertDialogTitle>
            <AlertDialogDescription>
              This checks the work of {plural(handedIn, "student")} again and
              can take a while.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => run.mutate({ assignmentId: workId })}
            >
              Run again
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}
