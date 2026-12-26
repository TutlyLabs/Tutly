"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { Archive, Play } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { SearchBox } from "@/components/teach/SearchBox";
import { capital, dayName } from "@/lib/when";
import { api, type RouterInputs, type RouterOutputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { Progress } from "@tutly/ui/progress";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { HandInRow, markingHref, workWords } from "./HandInRow";
import { MarkingSkeleton, RowsSkeleton } from "./MarkingSkeleton";

type Overview = RouterOutputs["marking"]["overview"];
type Tab = RouterInputs["marking"]["list"]["tab"];

const HOME = "/tutor/assignments/submissions";
const ALL = "all";
/** Up to here every hand-in is listed. More are shown by assignment. */
const FEW = 12;
const LONGEST = 5;
const PAGE_ROWS = 25;

export default function MarkingPage() {
  const { data, isError, refetch } = api.marking.overview.useQuery();
  if (!data)
    return isError ? (
      <LoadError
        onRetry={() => void refetch()}
        className="mx-auto max-w-[73.5rem]"
      />
    ) : (
      <MarkingSkeleton />
    );
  return <Loaded overview={data} />;
}

function Loaded({ overview }: { overview: Overview }) {
  const router = useRouter();
  const wanted = useSearchParams().get("tab");
  const [courseId, setCourseId] = useState(ALL);
  const { courses, toMark, marked, older } = overview;
  const tabs = [
    { name: "toMark" as const, label: "To mark", count: toMark },
    { name: "marked" as const, label: "Marked", count: marked },
    ...(older > 0
      ? [{ name: "older" as const, label: "Older", count: older }]
      : []),
  ];
  const tab: Tab = tabs.find(({ name }) => name === wanted)?.name ?? "toMark";
  const open = (name: Tab) =>
    router.replace(`${HOME}?tab=${name}`, { scroll: false });
  const chosen = courseId === ALL ? undefined : courseId;

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <PhoneTitle>Submissions</PhoneTitle>
      <div className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow<Tab> label="Hand-ins" tabs={tabs} value={tab} onChange={open} />
        {courses.length > 1 && (
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger
              aria-label="Course"
              className="bg-soft dark:bg-soft w-auto max-w-64 rounded-full border-transparent px-4.5 font-semibold"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value={ALL}>
                {courses.length === 2 ? "Both courses" : "All courses"}
              </SelectItem>
              {courses.map(({ id, title }) => (
                <SelectItem key={id} value={id}>
                  {title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
        <div className="min-w-0">
          {tab === "toMark" ? (
            <ToMark overview={overview} courseId={chosen} open={open} />
          ) : (
            <Listed key={`${tab} ${courseId}`} tab={tab} courseId={chosen} />
          )}
        </div>
        <aside className="max-lg:mt-8">
          <YourMarks own={overview.own} />
        </aside>
      </div>
    </div>
  );
}

function ToMark({
  overview: { piles: all, older, olderThan, marked },
  courseId,
  open,
}: {
  overview: Overview;
  courseId: string | undefined;
  open: (tab: Tab) => void;
}) {
  const piles = all.filter((pile) => !courseId || pile.courseId === courseId);
  const total = piles.reduce((sum, pile) => sum + pile.toMark, 0);
  const isFew = total <= FEW;
  const { data, isError, refetch } = api.marking.list.useQuery(
    { tab: "toMark", courseId, limit: isFew ? FEW : LONGEST },
    { enabled: total > 0, placeholderData: keepPreviousData },
  );
  const olderLine = older > 0 && !courseId && (
    <section className="border-line rounded-panel mt-9 flex flex-wrap items-center gap-x-4 gap-y-3 border px-4 py-3.5 md:px-5">
      <Archive aria-hidden className="text-muted-foreground size-4.75" />
      <div className="min-w-0 flex-1 leading-[1.4]">
        <h2 className="text-item">
          {older === 1
            ? "One older hand-in has no mark"
            : `${older} older hand-ins have no mark`}
        </h2>
        <p className="text-muted-foreground text-small">
          From before {dayName(olderThan)}
        </p>
      </div>
      <Button variant="secondary" size="sm" onClick={() => open("older")}>
        Look at them
      </Button>
    </section>
  );

  if (total === 0)
    return (
      <>
        <EmptyPage
          thing="party"
          title={
            marked > 0 ? "Everything new is marked" : "Nothing to mark yet"
          }
          action={
            marked > 0 && (
              <Button variant="secondary" onClick={() => open("marked")}>
                Look at your marks
              </Button>
            )
          }
        >
          Work shows here as soon as one of your students hands something in.
        </EmptyPage>
        {olderLine}
      </>
    );
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <RowsSkeleton />
    );

  if (isFew)
    return (
      <>
        {piles.map((pile, index) => (
          <section key={pile.id} className="not-first:mt-9">
            <header className="border-line flex flex-wrap items-center gap-3.5 border-b pb-3.5">
              <SubjectLogo course={pile.courseTitle} />
              <div className="min-w-0 flex-1 basis-3/5">
                <h2 className="text-item">{pile.title}</h2>
                <Parts className="text-muted-foreground text-small">
                  {workWords(pile)}
                </Parts>
              </div>
              <Button
                asChild
                variant={index === 0 ? "default" : "secondary"}
                className="shrink-0 max-md:w-full"
              >
                <Link href={markingHref(pile.id)}>
                  <Play className="fill-current" />
                  Start marking
                </Link>
              </Button>
            </header>
            <Rows>
              {data.items
                .filter(({ work }) => work.id === pile.id)
                .map((item) => (
                  <HandInRow key={item.id} item={item} />
                ))}
            </Rows>
          </section>
        ))}
        {olderLine}
      </>
    );

  return (
    <>
      <Section title="By assignment" className="mt-0">
        <Rows>
          {piles.map((pile, index) => (
            <Row
              key={pile.id}
              className="flex-wrap md:flex-nowrap"
              lead={<SubjectLogo course={pile.courseTitle} />}
              title={pile.title}
              facts={workWords(pile)}
            >
              <div className="w-47.5 shrink-0 max-md:order-last max-md:w-full">
                <p className="text-muted-foreground mb-1.75 text-[0.84375rem] leading-tight">
                  <b className="text-foreground text-[0.9375rem] font-semibold">
                    {pile.toMark}
                  </b>{" "}
                  to mark, {pile.handedIn} handed in
                </p>
                <Progress
                  value={pile.marked}
                  max={pile.handedIn}
                  label={`Marked of ${pile.title}`}
                />
              </div>
              <Button
                asChild
                variant={index === 0 ? "default" : "secondary"}
                className="shrink-0"
              >
                <Link
                  href={markingHref(pile.id)}
                  aria-label={`Mark ${pile.title}`}
                >
                  Mark
                </Link>
              </Button>
            </Row>
          ))}
        </Rows>
      </Section>
      <Section title="Longest waiting">
        <Rows>
          {data.items.map((item) => (
            <HandInRow key={item.id} item={item} showsWork />
          ))}
        </Rows>
      </Section>
      {olderLine}
    </>
  );
}

function Listed({
  tab,
  courseId,
}: {
  tab: Exclude<Tab, "toMark">;
  courseId: string | undefined;
}) {
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const [paged, setPaged] = useState({ search, page: 1 });
  const { data, isError, isPlaceholderData, refetch } =
    api.marking.list.useQuery(
      {
        tab,
        courseId,
        search: search || undefined,
        page: paged.search === search ? paged.page : 1,
        limit: PAGE_ROWS,
      },
      { placeholderData: keepPreviousData },
    );
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <RowsSkeleton />
    );
  return (
    <>
      <SearchBox
        label="Name or roll number"
        value={text}
        onChange={setText}
        className="mb-1.5 md:w-72"
      />
      {data.items.length === 0 && (
        <p className="text-muted-foreground py-6">
          {search
            ? `Nobody here is called “${search}”.`
            : "Nothing is marked yet."}
        </p>
      )}
      <Rows className={cn(isPlaceholderData && "opacity-60")}>
        {data.items.map((item) => (
          <HandInRow key={item.id} item={item} showsWork />
        ))}
      </Rows>
      {data.totalPages > 1 && (
        <Pagination
          className="mt-5"
          page={data.page}
          pageSize={PAGE_ROWS}
          total={data.total}
          onPageChange={(page) => setPaged({ search, page })}
        />
      )}
    </>
  );
}

function YourMarks({
  own: { recently, average, waitingSince },
}: {
  own: Overview["own"];
}) {
  const facts = [
    { name: "Last 30 days", value: recently },
    ...(average !== null
      ? [{ name: "Average mark", value: <OutOf value={average} of={10} /> }]
      : []),
    ...(waitingSince
      ? [{ name: "Waiting since", value: capital(dayName(waitingSince)) }]
      : []),
  ];
  return (
    <Panel title="Your marks">
      <Facts items={facts} />
    </Panel>
  );
}
