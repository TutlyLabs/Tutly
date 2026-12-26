"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import { PageLayout } from "@/components/PageLayout";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { toast } from "@tutly/ui/toast";

import { markingHref, workWords } from "./HandInRow";
import { MarkBar } from "./MarkBar";
import { MarkPanel, type Draft } from "./MarkPanel";
import { nextToMark } from "./next-to-mark";
import { Queue } from "./Queue";
import { ScreenSkeleton } from "./ScreenSkeleton";
import { Stage, workInput, type QueueItem } from "./Stage";

type Data = RouterOutputs["marking"]["queue"];

const HOME = "/tutor/assignments/submissions";

export default function MarkingScreen({
  assignmentId,
  submissionId,
  username,
}: {
  assignmentId: string;
  submissionId?: string;
  /** Older links name the student. */
  username?: string;
}) {
  // The order stays as it was, so that nobody moves away under the mouse.
  const { data, isError, refetch } = api.marking.queue.useQuery(
    { assignmentId },
    { staleTime: Infinity, refetchOnWindowFocus: false },
  );
  return (
    <PageLayout
      hideHeader
      hideSidebar
      hideCrisp
      className="overflow-hidden !p-0"
    >
      {data ? (
        data.items.length > 0 ? (
          <Loaded
            data={data}
            first={
              data.items.find(
                ({ id, person }) =>
                  id === submissionId || person.username === username,
              )?.id
            }
          />
        ) : (
          <div className="mx-auto max-w-[73.5rem] p-4 md:p-10">
            <EmptyPage
              thing="hourglass"
              title="Nothing handed in yet"
              action={
                <Button asChild variant="secondary">
                  <Link href={HOME}>Back</Link>
                </Button>
              }
            >
              Work shows here as soon as one of your students hands something
              in.
            </EmptyPage>
          </div>
        )
      ) : isError ? (
        <div className="mx-auto max-w-[73.5rem] p-4 md:p-10">
          <LoadError onRetry={() => void refetch()} />
        </div>
      ) : (
        <ScreenSkeleton />
      )}
    </PageLayout>
  );
}

const draftOf = ({ own, words, mayShow }: QueueItem): Draft => ({
  score: own,
  words,
  mayShow,
});

function Loaded({ data, first }: { data: Data; first: string | undefined }) {
  const { work, items, sentences } = data;
  const [chosen, setChosen] = useState(
    () => first ?? (items.find(({ isMarked }) => !isMarked) ?? items[0]!).id,
  );
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(new Map());
  const item = items.find(({ id }) => id === chosen) ?? items[0]!;
  const at = items.indexOf(item);
  const draft = drafts.get(item.id) ?? draftOf(item);
  const next = nextToMark(items, item.id);

  const utils = api.useUtils();
  const key = { assignmentId: work.id };
  const save = api.marking.save.useMutation();
  const saving = useRef(0);

  const choose = (id: string) => {
    setChosen(id);
    window.history.replaceState(null, "", markingHref(work.id, id));
  };
  const change = (id: string, value: Draft | undefined) =>
    setDrafts((now) => {
      const all = new Map(now);
      if (value) all.set(id, value);
      else all.delete(id);
      return all;
    });
  const put = (saved: QueueItem) =>
    utils.marking.queue.setData(
      key,
      (now) =>
        now && {
          ...now,
          items: now.items.map((other) =>
            other.id === saved.id ? saved : other,
          ),
        },
    );

  /** The list and the next student do not wait for the server. */
  const store = async (before: QueueItem, draft: Draft) => {
    const { score, words } = draft;
    const mayShow = draft.mayShow && words.trim() !== "";
    const isByTests =
      score === null &&
      before.tests !== null &&
      before.tests.passed === before.tests.total;
    put({
      ...before,
      own: score,
      words: words.trim(),
      mayShow,
      isMarked: score !== null || isByTests,
      isByTests,
    });
    change(before.id, undefined);
    saving.current += 1;
    try {
      await save.mutateAsync({
        submissionId: before.id,
        score: score === before.own ? undefined : score,
        words,
        mayShow,
      });
      return true;
    } catch (error) {
      put(before);
      change(before.id, draft);
      toast.failed(`save the mark of ${before.person.name}`, error, () =>
        store(before, draft),
      );
      return false;
    } finally {
      saving.current -= 1;
      void utils.marking.overview.invalidate();
      void utils.marking.list.invalidate();
      void utils.staffWork.invalidate();
      void utils.menu.staff.invalidate();
    }
  };
  const canSave =
    !(draft.score === null && item.own === null) &&
    !(
      draft.score === item.own &&
      draft.words.trim() === item.words.trim() &&
      draft.mayShow === item.mayShow
    );
  const saveAndGo = async () => {
    if (!canSave) return;
    const stored = store(item, draft);
    if (next && next.id !== item.id) choose(next.id);
    else if ((await stored) && draft.score !== null)
      toast.done("Everything is marked");
  };

  // A closed tab takes a mark with it that is still on its way.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (saving.current > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // The next one is ready before it is asked for.
  const ahead = next?.id;
  useEffect(() => {
    if (!ahead || work.mode === "EXTERNAL_LINK") return;
    const timer = setTimeout(
      () =>
        void utils.assignments.getAssignmentEvaluateData.prefetch(
          workInput(work.id, ahead),
          { staleTime: 5 * 60_000 },
        ),
      600,
    );
    return () => clearTimeout(timer);
  }, [ahead, work.id, work.mode, utils]);

  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    keys.current = (event) => {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        void saveAndGo();
        return;
      }
      const isTyping =
        event.target instanceof HTMLElement &&
        event.target.closest("input, textarea, [contenteditable=true]");
      if (isTyping || event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^\d$/.test(event.key))
        change(item.id, { ...draft, score: Number(event.key) });
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      const other = step && items[at + step];
      const isTab =
        event.target instanceof HTMLElement &&
        event.target.closest("[role=tab]");
      if (other && !isTab) choose(other.id);
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const panel = {
    item,
    draft,
    sentences,
    canSave,
    hasNext: next !== undefined && next.id !== item.id,
    onChange: (value: Draft) => change(item.id, value),
    onSave: () => void saveAndGo(),
    onDeleted: () => {
      const other = items[at + 1] ?? items[at - 1];
      if (other) choose(other.id);
      change(item.id, undefined);
      utils.marking.queue.setData(
        key,
        (now) =>
          now && {
            ...now,
            items: now.items.filter(({ id }) => id !== item.id),
          },
      );
      void utils.marking.overview.invalidate();
      void utils.marking.list.invalidate();
      void utils.staffWork.invalidate();
      void utils.menu.staff.invalidate();
    },
  };
  const place = useMemo(() => workWords(work).join(", "), [work]);
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-15 shrink-0 items-center gap-2 pr-3 pl-1.5 md:h-17 md:gap-4 md:px-5">
        <Link
          href={HOME}
          aria-label="Close"
          className="grid size-9.5 shrink-0 place-items-center rounded-full"
        >
          <X className="size-5.5" />
        </Link>
        <div className="min-w-0 flex-1 leading-[1.3]">
          <h1 className="truncate text-[1.03125rem] font-semibold tracking-[-0.015em]">
            {work.title}
          </h1>
          <p className="text-muted-foreground truncate text-[0.84375rem] max-md:hidden">
            {place}
          </p>
        </div>
        <div className="bg-soft flex h-10 shrink-0 items-center gap-1 rounded-full px-1 text-[0.90625rem] font-[550]">
          <Step
            label="Before"
            to={items[at - 1]}
            choose={choose}
            icon={<ChevronLeft />}
          />
          <span
            aria-live="polite"
            className="min-w-12.5 text-center tabular-nums md:min-w-17"
          >
            {at + 1} of {items.length}
          </span>
          <Step
            label="Next"
            to={items[at + 1]}
            choose={choose}
            icon={<ChevronRight />}
          />
        </div>
      </header>
      <div className="min-h-0 flex-1 max-md:flex max-md:flex-col md:grid md:grid-cols-[minmax(0,1fr)_21.5rem] md:gap-4 md:px-5 md:pb-5 lg:grid-cols-[14.75rem_minmax(0,1fr)_21.5rem]">
        <Queue items={items} current={item.id} onChoose={choose} />
        <Stage work={work} item={item} />
        <aside
          key={item.id}
          aria-label="Mark"
          className="bg-panel rounded-panel flex min-h-0 flex-col overflow-y-auto px-5 py-4.5 max-md:hidden"
        >
          <MarkPanel {...panel} />
        </aside>
        <MarkBar {...panel} />
      </div>
    </div>
  );
}

function Step({
  label,
  to,
  choose,
  icon,
}: {
  label: string;
  to: QueueItem | undefined;
  choose: (id: string) => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={!to}
      onClick={() => to && choose(to.id)}
      className="bg-background dark:bg-raised relative grid size-8 cursor-pointer place-items-center rounded-full after:absolute after:-inset-1 disabled:cursor-default disabled:opacity-40 [&_svg]:size-5"
    >
      {icon}
    </button>
  );
}
