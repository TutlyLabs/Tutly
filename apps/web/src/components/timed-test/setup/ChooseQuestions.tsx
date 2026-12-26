"use client";

import { useDeferredValue, useState } from "react";

import { Chosen, CHOSEN_GRID } from "@/components/teach/Chosen";
import { SearchBox } from "@/components/teach/SearchBox";
import { Tick } from "@/components/teach/Tick";
import { plural } from "@/lib/plural";
import { capital, dayName } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Facts } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabCount, TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { formatMark, fullMarks } from "@tutly/utils/papers";

import type { SavedQuestion } from "./QuestionDialog";
import { plainText } from "../question-text";
import { KIND_WORDS } from "./test-form";

type Listed = RouterOutputs["questions"]["list"]["items"][number];

const ALL = "all";
/** From here on the topics no longer fit side by side. */
const MANY = 4;
const AT_FIRST = 10;
const MOST = 100;
const RANDOM = 10;

const topicName = (topic: string | null) => topic ?? "Without a topic";

/** Topics with the number of their questions, the largest first. */
export function useTopics() {
  const { data } = api.questions.topics.useQuery();
  if (!data) return undefined;
  const counts = new Map<string, number>();
  for (const { topic, questions } of data)
    if (topic) counts.set(topic, (counts.get(topic) ?? 0) + questions);
  return {
    total: data.reduce((sum, { questions }) => sum + questions, 0),
    topics: [...counts]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
  };
}

/** The topics and a search field above a list of questions. */
export function QuestionFilter({
  topics,
  total,
  topic,
  onTopic,
  search,
  onSearch,
}: {
  topics: { name: string; count: number }[];
  total: number;
  topic: string;
  onTopic: (topic: string) => void;
  search: string;
  onSearch: (search: string) => void;
}) {
  const tabs = [
    ...topics.map(({ name, count }) => ({ name, label: name, count })),
    { name: ALL, label: "All", count: total },
  ];
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
      {tabs.length > MANY + 1 ? (
        <Select value={topic} onValueChange={onTopic}>
          <SelectTrigger
            aria-label="Topic"
            className="bg-soft dark:bg-soft w-auto max-w-full rounded-full border-transparent px-4.5 font-semibold"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-80">
            {tabs.map(({ name, label, count }) => (
              <SelectItem key={name} value={name}>
                <span className="truncate">{label}</span>
                <TabCount>{count}</TabCount>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <TabRow
          quiet
          label="Topics"
          tabs={tabs}
          value={topic}
          onChange={onTopic}
        />
      )}
      <SearchBox
        value={search}
        onChange={onSearch}
        label="Search"
        className="w-48 max-md:w-full"
      />
    </div>
  );
}

export const filterOf = (topic: string, search: string) => ({
  ...(topic !== ALL && { topic }),
  ...(search.trim() && { search: search.trim() }),
});

const usedWords = ({ usedAt }: Listed) =>
  usedAt ? `Last used ${dayName(usedAt)}` : "Never used";

/** One page of the list. More of them follow each other. */
function Page({
  page,
  limit,
  filter,
  known,
  chosen,
  onChoose,
}: {
  page: number;
  limit: number;
  filter: ReturnType<typeof filterOf>;
  known: ReadonlySet<string>;
  chosen: ReadonlyMap<string, SavedQuestion>;
  onChoose: (question: SavedQuestion, isChosen: boolean) => void;
}) {
  const { data, isError, refetch } = api.questions.list.useQuery({
    ...filter,
    page,
    limit,
  });
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <div aria-hidden className="grid gap-3 py-3">
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-11" />
        ))}
      </div>
    );
  return data.items.map((question) => {
    const { id, kind, text, points } = question;
    const isKnown = known.has(id);
    return (
      <li key={id}>
        <label
          className={
            isKnown
              ? "flex items-center gap-3 py-2.5 opacity-50"
              : "flex cursor-pointer items-center gap-3 py-2.5"
          }
        >
          <Tick
            checked={isKnown || chosen.has(id)}
            onChange={(isChosen) =>
              !isKnown && onChoose({ id, kind, text, points }, isChosen)
            }
          />
          <span className="min-w-0">
            <span className="text-item block truncate">{plainText(text)}</span>
            <Parts className="text-muted-foreground text-small">
              {KIND_WORDS[kind]}
              {isKnown ? "In this test already" : usedWords(question)}
            </Parts>
          </span>
        </label>
      </li>
    );
  });
}

/** Questions of the college, to be put into one part of a test. */
export function ChooseQuestions({
  known,
  canPick,
  onAdd,
  onNew,
}: {
  /** What the test has already. */
  known: ReadonlySet<string>;
  /** Only an empty part can get a random pick. */
  canPick: boolean;
  onAdd: (questions: SavedQuestion[], pick?: number) => void;
  onNew: () => void;
}) {
  const bank = useTopics();
  const utils = api.useUtils();
  const [topic, setTopic] = useState<string>();
  const [search, setSearch] = useState("");
  const [pages, setPages] = useState(0);
  const [chosen, setChosen] = useState<ReadonlyMap<string, SavedQuestion>>(
    new Map(),
  );
  const current = topic ?? bank?.topics[0]?.name ?? ALL;
  const filter = filterOf(current, useDeferredValue(search));
  const limit = pages === 0 ? AT_FIRST : MOST;
  const { data: first } = api.questions.list.useQuery({
    ...filter,
    page: 1,
    limit,
  });

  if (!bank) return <Skeleton className="rounded-box h-60" />;
  if (bank.total === 0)
    return (
      <EmptyState
        thing="memo"
        title="No question yet"
        action={<Button onClick={onNew}>Write the first one</Button>}
      >
        Every question you write or import is kept here, for this test and the
        next ones.
      </EmptyState>
    );

  const total = first?.total ?? 0;
  const shown = Math.min(total, Math.max(1, pages) * limit);
  const list = [...chosen.values()];
  const marks = fullMarks({ parts: [{ id: "", items: list }] });
  const takeAtRandom = async () => {
    try {
      const all = await utils.questions.choose.fetch(filter);
      onAdd(
        all.filter(({ id }) => !known.has(id)),
        RANDOM,
      );
    } catch (error) {
      toast.failed("take these questions", error);
    }
  };
  const topics = new Set(
    list.length > 0 ? [current === ALL ? "Several" : topicName(current)] : [],
  );
  return (
    <div className={CHOSEN_GRID}>
      <div className="min-w-0">
        <QuestionFilter
          {...bank}
          topic={current}
          onTopic={(next) => {
            setTopic(next);
            setPages(0);
          }}
          search={search}
          onSearch={(next) => {
            setSearch(next);
            setPages(0);
          }}
        />
        {first && total === 0 ? (
          <p className="text-muted-foreground py-6">
            No question has these words.
          </p>
        ) : (
          <ul className="divide-line divide-y">
            {Array.from({ length: Math.max(1, pages) }, (_, index) => (
              <Page
                key={index}
                page={index + 1}
                limit={limit}
                filter={filter}
                known={known}
                chosen={chosen}
                onChoose={(question, isChosen) => {
                  const next = new Map(chosen);
                  if (isChosen) next.set(question.id, question);
                  else next.delete(question.id);
                  setChosen(next);
                }}
              />
            ))}
          </ul>
        )}
        {shown < total && (
          <Button
            variant="secondary"
            className="mt-3 w-full"
            onClick={() => setPages(pages + 1)}
          >
            {total <= MOST
              ? `Show all ${total}`
              : `Show more of ${total.toLocaleString("en-IN")}`}
          </Button>
        )}
      </div>
      <Chosen
        count={chosen.size}
        nothing="Choose questions"
        action={`Add ${chosen.size}`}
      >
        {chosen.size > 0 && (
          <>
            <Facts
              items={[
                { name: "Topic", value: capital([...topics][0] ?? "") },
                { name: "Marks", value: formatMark(marks) },
              ]}
            />
            <Button className="mt-3 w-full" onClick={() => onAdd(list)}>
              Add {plural(chosen.size, "question")}
            </Button>
          </>
        )}
        {chosen.size === 0 && (
          <p className="text-muted-foreground text-small">
            Tick what belongs in this part.
          </p>
        )}
        {canPick && total > RANDOM && (
          <p className="text-muted-foreground text-small mt-3 text-center">
            Or let Tutly take some at random:{" "}
            <button
              type="button"
              onClick={() => void takeAtRandom()}
              className="text-foreground cursor-pointer font-semibold underline underline-offset-3"
            >
              {RANDOM} of these {Math.min(total, 300)}
            </button>
          </p>
        )}
      </Chosen>
    </div>
  );
}
