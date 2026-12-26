"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { ClassMark } from "@/components/learn/ClassMark";
import { classHref } from "@/components/learn/ClassRow";
import { useHeading } from "@/components/shell/heading";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { plural } from "@/lib/plural";
import { capital, dayName, timeOfDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";
import { formatDurationSeconds } from "@tutly/utils";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

type Video = RouterOutputs["videos"]["listRuns"]["runs"][number];

const FIRST = 10;
const MOST = 100;
/** Work that says nothing for so long is stuck. */
const STUCK_MS = 30 * 60_000;

/** Recordings that were uploaded to Tutly, the ones in work first. */
export function UploadedVideos() {
  useHeading("Uploaded videos");
  const [all, setAll] = useState(false);
  const { data, isError, refetch } = api.videos.listRuns.useQuery(
    { status: "all", limit: MOST },
    {
      refetchInterval: ({ state }) => {
        const counts = state.data?.counts;
        return counts && counts.UPLOADING + counts.PROCESSING > 0
          ? 3_000
          : 30_000;
      },
    },
  );
  if (!data) {
    return (
      <Page>
        {isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <Skeleton aria-busy className="rounded-panel h-80" />
        )}
      </Page>
    );
  }
  const { runs, counts } = data;
  if (runs.length === 0) {
    return (
      <Page>
        <EmptyPage thing="hourglass" title="No uploaded videos">
          Recordings from Drive and YouTube work without this page.
        </EmptyPage>
      </Page>
    );
  }
  const ready = runs.filter(({ status }) => status === "READY");
  const open = runs.filter(({ status }) => status !== "READY");
  const inWork = counts.UPLOADING + counts.PROCESSING;
  return (
    <Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          {open.length > 0 && (
            <Section title="Not finished" className="mt-0">
              <Rows>
                {open.map((video) => (
                  <OpenRow
                    key={video.id}
                    video={video}
                    onAgain={() => void refetch()}
                  />
                ))}
              </Rows>
            </Section>
          )}
          {ready.length > 0 && (
            <Section title="Ready" className={open.length ? undefined : "mt-0"}>
              <Rows>
                {(all ? ready : ready.slice(0, FIRST)).map((video) => (
                  <ReadyRow key={video.id} video={video} />
                ))}
              </Rows>
              {!all && ready.length > FIRST && (
                <Button
                  variant="secondary"
                  className="mt-3.5 w-full"
                  onClick={() => setAll(true)}
                >
                  {counts.READY > ready.length
                    ? `Show the latest ${ready.length}`
                    : `Show all ${ready.length}`}
                </Button>
              )}
            </Section>
          )}
        </div>
        <aside className="max-lg:mt-7">
          <Panel title={plural(counts.READY + counts.FAILED + inWork, "video")}>
            <Facts
              items={[
                { name: "Ready", value: counts.READY },
                ...(inWork ? [{ name: "In work", value: inWork }] : []),
                ...(counts.FAILED
                  ? [{ name: "Failed", value: counts.FAILED }]
                  : []),
              ]}
            />
          </Panel>
        </aside>
      </div>
    </Page>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto max-w-[73.5rem]">
    <PhoneTitle>Uploaded videos</PhoneTitle>
    {children}
  </div>
);

const whenOf = (date: Date) => {
  const day = dayName(date);
  return day === "today" ? `today, ${timeOfDay(date)}` : day;
};

function classOf({ class: classes }: Video) {
  const [cls] = classes;
  return {
    title: cls ? classTitle(cls.title) : "Without a class",
    number: cls ? numberInTitle(cls.title) : null,
    course: cls?.course?.title,
    href: cls?.courseId ? classHref(cls.courseId, cls.id) : null,
    editHref: cls?.courseId
      ? `/courses/class/edit?id=${cls.courseId}&classId=${cls.id}`
      : null,
  };
}

function Title({ href, title }: { href: string | null; title: string }) {
  if (!href) return <>{title}</>;
  return (
    <Link
      href={href}
      className="underline-offset-4 after:absolute after:inset-0 hover:underline"
    >
      {title}
    </Link>
  );
}

function ReadyRow({ video }: { video: Video }) {
  const { title, number, course, href } = classOf(video);
  return (
    <Row
      className="relative"
      lead={<ClassMark number={number} />}
      title={<Title href={href} title={title} />}
      facts={[
        ...(course ? [course] : []),
        ...(video.duration ? [formatDurationSeconds(video.duration)] : []),
      ]}
    >
      <span className="text-muted-foreground shrink-0 text-[0.90625rem] max-md:hidden">
        {capital(dayName(video.createdAt))}
      </span>
      {href && (
        <ChevronRight
          className="text-muted-foreground size-4.5 shrink-0"
          aria-hidden
        />
      )}
    </Row>
  );
}

function OpenRow({ video, onAgain }: { video: Video; onAgain: () => void }) {
  const { title, number, course, href, editHref } = classOf(video);
  const { status, progress, updatedAt, createdAt, id } = video;
  const [now] = useState(() => Date.now());
  const hasFailed = status === "FAILED";
  const isStuck =
    status === "PROCESSING" && now - updatedAt.getTime() > STUCK_MS;
  const retry = api.videos.retry.useMutation({
    onSuccess: () => {
      toast.done("Starts again soon");
      onAgain();
    },
    onError: (error) => toast.failed("start it again", error),
  });
  return (
    <Row
      className="relative flex-wrap"
      lead={<ClassMark number={number} />}
      title={<Title href={href} title={title} />}
      facts={[
        ...(course ? [course] : []),
        hasFailed
          ? "Tutly could not read the file"
          : `Uploaded ${whenOf(createdAt)}`,
      ]}
    >
      {hasFailed || isStuck ? (
        <div className="relative flex shrink-0 gap-2 max-sm:w-full max-sm:pl-13">
          <Button
            variant="secondary"
            size="sm"
            disabled={retry.isPending}
            aria-label={`Try ${title} again`}
            onClick={() => retry.mutate({ videoId: id })}
          >
            Try again
          </Button>
          {editHref && (
            <Button asChild variant="secondary" size="sm">
              <Link href={editHref} aria-label={`Replace ${title}`}>
                Replace
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <div role="status" className="w-44 shrink-0 max-sm:w-full max-sm:pl-13">
          <p className="text-muted-foreground mb-1.5 text-[0.84375rem]">
            {status === "UPLOADING"
              ? "Uploading"
              : progress > 0
                ? `${progress}% ready`
                : "Waits for its turn"}
          </p>
          <Progress value={progress} max={100} label="Ready" />
        </div>
      )}
    </Row>
  );
}
