"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";
import type { BookMarkCategory } from "@tutly/db/browser";
import { Bookmark as BookmarkIcon } from "lucide-react";

import { placeHref, PlaceMark, placeWords } from "@/components/saved/place";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { onDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { Row, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

type Bookmark = RouterOutputs["bookmarks"]["listBookmarks"]["items"][number];
type Tab = "ALL" | BookMarkCategory;

const PAGE_ROWS = 25;
const KINDS: Record<BookMarkCategory, string> = {
  CLASS: "Classes",
  ASSIGNMENT: "Assignments",
  DOUBT: "Questions",
  NOTIFICATION: "Notices",
};

export function OwnBookmarks() {
  const [tab, setTab] = useState<Tab>("ALL");
  const [page, setPage] = useState(1);
  const { data, isError, isPlaceholderData, refetch } =
    api.bookmarks.listBookmarks.useQuery(
      { category: tab === "ALL" ? undefined : tab, page, limit: PAGE_ROWS },
      { placeholderData: keepPreviousData },
    );
  if (!data) {
    return (
      <Page>
        {isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <BookmarksSkeleton />
        )}
      </Page>
    );
  }
  if (data.saved === 0) {
    return (
      <Page>
        <EmptyPage
          thing="books"
          title="No bookmarks yet"
          action={
            <Button asChild>
              <Link href="/courses">Open a class</Link>
            </Button>
          }
        >
          The bookmark beside the title of a class keeps it here, so you find it
          again before a test.
        </EmptyPage>
      </Page>
    );
  }
  const isMixed =
    new Set(data.items.map(({ place }) => place?.course.id)).size > 1;
  return (
    <Page>
      {data.counts.length > 1 && (
        <TabRow<Tab>
          label="What to show"
          className="mb-2"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setPage(1);
          }}
          tabs={[
            { name: "ALL", label: "All" },
            ...data.counts.map(({ category, count }) => ({
              name: category,
              label: KINDS[category],
              count,
            })),
          ]}
        />
      )}
      <Rows
        className={cn("max-w-[51.5rem]", isPlaceholderData && "opacity-60")}
      >
        {data.items.map((bookmark) => (
          <BookmarkRow
            key={bookmark.id}
            bookmark={bookmark}
            showsCourse={isMixed}
          />
        ))}
      </Rows>
      {data.totalPages > 1 && (
        <Pagination
          className="mt-5 max-w-[51.5rem]"
          page={data.page}
          pageSize={PAGE_ROWS}
          total={data.total}
          onPageChange={setPage}
        />
      )}
    </Page>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto max-w-[73.5rem]">
    <PhoneTitle>Bookmarks</PhoneTitle>
    {children}
  </div>
);

/** Without its bookmark the row stays until the page is left. */
function BookmarkRow({
  bookmark,
  showsCourse,
}: {
  bookmark: Bookmark;
  showsCourse: boolean;
}) {
  const { category, objectId, causedObjects, place, createdAt } = bookmark;
  const utils = api.useUtils();
  const [isMarked, setIsMarked] = useState(true);
  const { mutate, isPending } = api.bookmarks.toggleBookmark.useMutation({
    onSuccess: ({ bookmarked }) => {
      setIsMarked(bookmarked);
      void utils.bookmarks.invalidate(undefined, { refetchType: "none" });
    },
    onError: () => toast.failed("change the bookmark"),
  });
  const title = placeWords(bookmark);
  const href = placeHref(bookmark);
  return (
    <Row
      className="relative"
      lead={<PlaceMark {...bookmark} />}
      title={
        href ? (
          <Link
            href={href}
            className="underline-offset-4 after:absolute after:inset-0 hover:underline"
          >
            {title}
          </Link>
        ) : (
          <span className="text-muted-foreground">{title}</span>
        )
      }
      facts={[
        showsCourse && place?.course.title,
        `Saved ${onDay(createdAt)}`,
      ].filter(Boolean)}
    >
      <button
        type="button"
        aria-pressed={isMarked}
        aria-label={`Bookmark ${title}`}
        disabled={isPending}
        onClick={() =>
          mutate({
            category,
            objectId,
            causedObjects: (causedObjects ?? {}) as Record<string, string>,
          })
        }
        className="hover:bg-soft relative -mr-2.5 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150"
      >
        <BookmarkIcon
          aria-hidden
          className={cn(
            "size-4.75",
            isMarked ? "fill-current" : "text-muted-foreground",
          )}
        />
      </button>
    </Row>
  );
}

export const BookmarksSkeleton = () => (
  <div aria-busy className="flex max-w-[51.5rem] flex-col gap-6 pt-2">
    {[0, 1, 2, 3, 4].map((row) => (
      <div key={row} className="flex items-center gap-3.5">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1">
          <Skeleton className="h-4 w-2/5 rounded-full" />
          <Skeleton className="mt-2 h-3.5 w-1/4 rounded-full" />
        </div>
      </div>
    ))}
  </div>
);
