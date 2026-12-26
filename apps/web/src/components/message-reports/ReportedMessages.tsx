"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";

import { sentAt } from "@/components/college-notices/words";
import { More } from "@/components/More";
import { useHeading } from "@/components/shell/heading";
import { firstName } from "@/lib/first-name";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { SectionAction } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import type { Report } from "./words";
import { Said } from "./Said";
import { placeWords, reporterWords } from "./words";

const DECISIONS = { DELETED: "Deleted", KEPT: "Nothing wrong" };

/** For the admins of a college: what somebody reported, and what was decided. */
export function ReportedMessages() {
  useHeading("Reported messages", "/community");
  const [tab, setTab] = useState<"open" | "done">("open");
  const isDone = tab === "done";
  const { data, isError, refetch, hasNextPage, fetchNextPage } =
    api.messageReports.list.useInfiniteQuery(
      { isDone },
      { getNextPageParam: (page) => page.nextCursor, staleTime: 0 },
    );
  const reports = data?.pages.flatMap(({ items }) => items) ?? [];
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <h1 className="sr-only">Reported messages</h1>
      <TabRow
        tabs={[
          { name: "open", label: "Open" },
          { name: "done", label: "Done" },
        ]}
        value={tab}
        onChange={setTab}
        label="Reported messages"
        className="mb-6.5"
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-9 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          {isError && !data && <LoadError onRetry={() => void refetch()} />}
          {!data && !isError && <ReportsSkeleton />}
          {data && reports.length === 0 && (
            <Rows>
              <Row
                lead={
                  <RowMark>
                    <Check aria-hidden />
                  </RowMark>
                }
                title={isDone ? "Nothing decided yet" : "Nothing open"}
                facts={
                  isDone
                    ? "What you decide about a message stands here."
                    : "You get a notification when somebody reports a message."
                }
              />
            </Rows>
          )}
          {isDone ? (
            <ul className="divide-line divide-y">
              {reports.map((report) => (
                <Decided key={report.id} report={report} />
              ))}
            </ul>
          ) : (
            <ul className="divide-line divide-y">
              {reports.map((report) => (
                <Open key={report.id} report={report} />
              ))}
            </ul>
          )}
          {hasNextPage && (
            <More key={reports.length} onReach={() => void fetchNextPage()} />
          )}
        </div>
        <aside>{isDone ? <HowLong /> : <WhatHappens />}</aside>
      </div>
    </div>
  );
}

function Open({ report }: { report: Report }) {
  const router = useRouter();
  const utils = api.useUtils();
  const { id: messageId, message, before, after, where, reports } = report;
  const { sender } = message;
  const latest = reports[reports.length - 1];
  const decide = api.messageReports.decide.useMutation({
    onSuccess: async (_, { decision }) => {
      toast.done(
        decision === "DELETED" ? "Message deleted" : "The message stays",
      );
      void utils.chat.list.invalidate();
      await utils.messageReports.list.invalidate();
    },
    onError: (error) => {
      toast.failed("save it", error);
      void utils.messageReports.list.invalidate();
    },
  });
  const write = api.chat.createOrGetDM.useMutation({
    onSuccess: ({ groupId }) => router.push(`/community?g=${groupId}`),
    onError: () => toast.failed("open the chat"),
  });
  return (
    <li className="pt-5.5 pb-6.5 first:pt-0">
      <h2 className="text-[1.0625rem] font-semibold tracking-[-0.015em]">
        {reporterWords(reports)} reported a message
      </h2>
      <Parts className="text-muted-foreground text-sm">
        <span>{placeWords(where)}</span>
        {latest && (
          <time dateTime={latest.at.toISOString()}>{sentAt(latest.at)}</time>
        )}
      </Parts>
      {reports.map(
        ({ reason, reporter }) =>
          reason && (
            <blockquote key={reporter.id} className="mt-2 break-words">
              “{reason}”
              {reports.length > 1 && (
                <span className="text-muted-foreground text-sm">
                  {" "}
                  {reporter.name}
                </span>
              )}
            </blockquote>
          ),
      )}
      <ol className="bg-panel mt-3.5 rounded-[1.125rem] p-2">
        {before && <Said message={before} />}
        <Said message={message} isMeant isRaised />
        {after && <Said message={after} />}
      </ol>
      {(where.isDirect || report.isGone) && (
        <p className="text-muted-foreground mt-2.5 text-sm">
          {where.isDirect &&
            "You see only this message. The rest stays between the two. "}
          {report.isGone &&
            `${firstName(sender.name)} has deleted it meanwhile, so nobody else sees it any more.`}
        </p>
      )}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 max-md:*:flex-1">
        <Button
          variant="secondary"
          disabled={decide.isPending}
          onClick={() => decide.mutate({ messageId, decision: "DELETED" })}
        >
          Delete the message
        </Button>
        <Button
          variant="secondary"
          disabled={decide.isPending}
          onClick={() => decide.mutate({ messageId, decision: "KEPT" })}
        >
          Nothing wrong here
        </Button>
        <SectionAction
          className="max-md:mt-2 max-md:basis-full md:ml-auto"
          disabled={write.isPending}
          onClick={() => write.mutate({ targetUserId: sender.id })}
        >
          Write to {firstName(sender.name)}
        </SectionAction>
      </div>
    </li>
  );
}

/** A line of what was decided, and the message itself when it is opened. */
function Decided({ report }: { report: Report }) {
  const [isOpen, setOpen] = useState(false);
  const { message, where, reports, decision, decidedAt, decidedBy } = report;
  const { sender } = message;
  return (
    <li>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpen((now) => !now)}
        className="flex w-full cursor-pointer items-center gap-3 py-3.25 text-left md:gap-3.5"
      >
        <PersonAvatar accountId={sender.id} src={sender.image} size={40} />
        <span className="min-w-0 flex-1">
          <span className="text-item block truncate max-md:whitespace-normal">
            {sender.name} in{" "}
            {where.isDirect ? "a conversation of two" : where.name}
          </span>
          <span className="text-muted-foreground text-small block truncate">
            {decision && DECISIONS[decision]}
            {decidedBy && ` by ${decidedBy}`}
          </span>
        </span>
        {decidedAt && (
          <time
            dateTime={decidedAt.toISOString()}
            className="text-muted-foreground text-small shrink-0"
          >
            {capital(dayName(decidedAt))}
          </time>
        )}
        <ChevronDown
          className={cn(
            "text-muted-foreground size-4.25 shrink-0 transition-transform duration-150",
            isOpen && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      {isOpen && (
        <div className="pb-4 md:pl-13.5">
          <ul className="bg-panel rounded-[1.125rem] p-2">
            <Said message={message} isMeant isRaised />
          </ul>
          <p className="text-muted-foreground mt-2.5 text-sm">
            Reported by {reporterWords(reports)}
            {reports[0]?.reason && `: “${reports[0].reason}”`}
          </p>
        </div>
      )}
    </li>
  );
}

const WhatHappens = () => (
  <Panel title="What happens then">
    {[
      [
        "Delete the message",
        "It is gone for everybody. The writer sees that the college deleted it.",
      ],
      ["Nothing wrong here", "The message stays. The writer learns nothing."],
      [
        "The person who reported it",
        "gets a short answer both times. Nobody else learns the name.",
      ],
    ].map(([title, text]) => (
      <p
        key={title}
        className="text-muted-foreground mt-3 text-[0.90625rem] leading-[1.45]"
      >
        <b className="text-foreground block font-semibold">{title}</b>
        {text}
      </p>
    ))}
  </Panel>
);

const HowLong = () => (
  <Panel title="How long they stay">
    <p className="text-muted-foreground">
      Deleted messages can be read here for 90 days, then they are gone for
      good.
    </p>
  </Panel>
);

function ReportsSkeleton() {
  return (
    <div aria-busy className="space-y-3.5">
      <Skeleton className="h-5 w-64" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-44 w-full rounded-[1.125rem]" />
    </div>
  );
}
