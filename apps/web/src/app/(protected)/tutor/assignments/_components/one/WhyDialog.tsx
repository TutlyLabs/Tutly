"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { markingHref } from "@/app/(protected)/assignments/_components/marking/HandInRow";
import { capital } from "@/lib/when";
import { api } from "@/trpc/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";

import type { StaffWorkPage } from "./StaffAssignment";

/** What goes wrong in one test, and in whose work. */
export function WhyDialog({
  workId,
  test: { id, name, passed, total },
  onClose,
}: {
  workId: string;
  test: StaffWorkPage["tests"][number];
  onClose: () => void;
}) {
  const { data, isError, refetch } = api.staffWork.failures.useQuery({
    assignmentId: workId,
    test: id,
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="pr-8 text-balance">
            {capital(name)}
          </DialogTitle>
          <DialogDescription>
            {total - passed} of {total} do not pass
          </DialogDescription>
        </DialogHeader>
        {data ? (
          <>
            <section>
              <h3 className="text-[0.96875rem] font-semibold">
                What goes wrong
              </h3>
              <ul className="mt-2 grid gap-1.5">
                {data.reasons.map(({ text, count }) => (
                  <li
                    key={text}
                    className="bg-soft flex items-baseline justify-between gap-4 rounded-xl px-3.5 py-2.5"
                  >
                    <code className="min-w-0 font-mono text-[0.8125rem] leading-normal break-words">
                      {text}
                    </code>
                    <span className="text-small shrink-0 font-semibold">
                      {count}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="text-[0.96875rem] font-semibold">In whose work</h3>
              <Rows className="mt-1">
                {data.people.map(({ person, submissionId }) => (
                  <Row
                    key={submissionId}
                    className="relative py-2.5"
                    lead={
                      <PersonAvatar
                        accountId={person.id}
                        src={person.image}
                        size={36}
                      />
                    }
                    title={
                      <Link
                        href={markingHref(workId, submissionId)}
                        className="after:absolute after:inset-0"
                      >
                        {person.name}
                      </Link>
                    }
                    facts={[person.username]}
                  >
                    <ChevronRight
                      aria-hidden
                      className="text-muted-foreground size-4.5 shrink-0"
                    />
                  </Row>
                ))}
              </Rows>
              {data.total > data.people.length && (
                <p className="text-muted-foreground text-small mt-2.5">
                  And {data.total - data.people.length} more
                </p>
              )}
            </section>
          </>
        ) : isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <div role="status" aria-label="Loading" className="grid gap-2">
            <Skeleton className="h-10 rounded-xl" />
            <Skeleton className="h-10 rounded-xl" />
            <Skeleton className="h-40 rounded-xl" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
