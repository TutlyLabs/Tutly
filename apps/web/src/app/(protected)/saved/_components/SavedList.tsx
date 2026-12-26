"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { SearchBox } from "@/components/teach/SearchBox";
import { api, type RouterInputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Rows } from "@tutly/ui/row";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { SavedRow } from "./SavedRow";

type Tab = NonNullable<NonNullable<RouterInputs["saved"]["list"]>["tab"]>;

const LABELS: Record<Tab, string> = {
  all: "All",
  notes: "Notes",
  bookmarks: "Bookmarks",
};
const TABS = Object.keys(LABELS) as Tab[];
const ALL = "all";
/** What one looks at first, then what fits in one answer. */
const STEPS = [10, 100, 300];

/** Notes and bookmarks in one list, one row for each thing. */
export function SavedList() {
  const router = useRouter();
  const wanted = useSearchParams().get("tab");
  const tab = TABS.find((name) => name === wanted) ?? "all";
  const [text, setText] = useState("");
  const [courseId, setCourseId] = useState(ALL);
  const [chosenTags, setChosenTags] = useState<string[]>([]);
  const [step, setStep] = useState(0);
  const search = useDebounce(text.trim(), 300);
  // Tags belong to notes, so other tabs have none to choose.
  const tags = tab === "notes" ? chosenTags : [];
  const { data, isError, isPlaceholderData, refetch } = api.saved.list.useQuery(
    {
      tab,
      courseId: courseId === ALL ? undefined : courseId,
      tags,
      search: search || undefined,
      limit: STEPS[step],
    },
    { placeholderData: keepPreviousData },
  );

  if (!data) {
    return (
      <Page>
        {isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <SavedSkeleton />
        )}
      </Page>
    );
  }
  if (data.counts.all === 0) {
    return (
      <Page>
        <EmptyPage
          thing="memo"
          title="Nothing saved yet"
          action={
            <Button asChild>
              <Link href="/courses">Open a class</Link>
            </Button>
          }
        >
          Write beside a class, or tap the bookmark. Both stand here.
        </EmptyPage>
      </Page>
    );
  }
  const rest = data.total - data.items.length;
  const next = STEPS[step + 1];
  return (
    <Page>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow<Tab>
          label="What to show"
          value={tab}
          onChange={(name) => {
            setStep(0);
            router.replace(`/saved?tab=${name}`, { scroll: false });
          }}
          tabs={TABS.map((name) => ({
            name,
            label: LABELS[name],
            count: data.counts[name],
          }))}
        />
        <div className="flex gap-2 max-md:w-full">
          {data.courses.length > 1 && (
            <Select value={courseId} onValueChange={setCourseId}>
              <SelectTrigger
                aria-label="Course"
                className="bg-soft dark:bg-soft h-10.5 w-auto max-w-52 shrink-0 rounded-full border-transparent px-4.5 font-semibold max-md:max-w-40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value={ALL}>All courses</SelectItem>
                {data.courses.map(({ id, title }) => (
                  <SelectItem key={id} value={id}>
                    {title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <SearchBox
            label="Search"
            value={text}
            onChange={setText}
            className="max-md:min-w-0 max-md:flex-1 md:w-62.5"
          />
        </div>
      </div>
      {tab === "notes" && data.tags.length > 0 && (
        <Tags tags={data.tags} chosen={chosenTags} onChange={setChosenTags} />
      )}
      {data.items.length === 0 && (
        <p className="text-muted-foreground py-6">
          {search
            ? `Nothing with “${search}”.`
            : tab === "notes"
              ? "No note here."
              : "No bookmark here."}
        </p>
      )}
      <Rows className={cn("mt-1.5", isPlaceholderData && "opacity-60")}>
        {data.items.map((item) => (
          <SavedRow
            key={item.objectId}
            item={item}
            asked={search}
            knownTags={data.tags.map(({ tag }) => tag)}
          />
        ))}
      </Rows>
      {rest > 0 && next && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          disabled={isPlaceholderData}
          onClick={() => setStep(step + 1)}
        >
          {data.total <= next
            ? `Show all ${data.total}`
            : `Show ${next - data.items.length} more`}
        </Button>
      )}
    </Page>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="max-w-[53.75rem]">
    <PhoneTitle>Saved</PhoneTitle>
    {children}
  </div>
);

function Tags({
  tags,
  chosen,
  onChange,
}: {
  tags: { tag: string; count: number }[];
  chosen: string[];
  onChange: (tags: string[]) => void;
}) {
  return (
    <div className="mt-3.5 mb-1 flex flex-wrap gap-1.5">
      {tags.map(({ tag, count }) => {
        const isChosen = chosen.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            aria-pressed={isChosen}
            onClick={() =>
              onChange(
                isChosen
                  ? chosen.filter((one) => one !== tag)
                  : [...chosen, tag],
              )
            }
            className={cn(
              "max-w-full cursor-pointer truncate rounded-full px-3 py-1.5 text-[0.84375rem] font-medium",
              isChosen
                ? "bg-primary text-primary-foreground"
                : "bg-soft hover:bg-track",
            )}
          >
            {tag}
            <span className="ml-1.5 font-normal opacity-60">{count}</span>
          </button>
        );
      })}
    </div>
  );
}

export const SavedSkeleton = () => (
  <div aria-busy className="flex flex-col gap-6">
    <Skeleton className="h-10 w-72 rounded-full" />
    {[0, 1, 2, 3, 4].map((row) => (
      <div key={row} className="flex gap-3.5">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1">
          <Skeleton className="h-4 w-2/5 rounded-full" />
          <Skeleton className="mt-2.5 h-3.5 w-1/4 rounded-full" />
        </div>
      </div>
    ))}
  </div>
);
