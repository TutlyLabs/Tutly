"use client";

import { useDeferredValue, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  EllipsisVertical,
  Pencil,
  Plus,
  Upload,
} from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { plural } from "@/lib/plural";
import { capital } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Rows, Row } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";
import { formatMark } from "@tutly/utils/papers";

import { plainText } from "../question-text";
import { filterOf, QuestionFilter, useTopics } from "../setup/ChooseQuestions";
import { ALL_QUESTIONS } from "../setup/links";
import { QuestionDialog } from "../setup/QuestionDialog";
import { KIND_WORDS } from "../setup/test-form";
import { WorkTabs } from "./WorkTabs";

type Listed = RouterOutputs["questions"]["list"]["items"][number];

const PAGE = "mx-auto max-w-[73.5rem]";
const LIMIT = 25;

const ImportQuestions = dynamic(
  () => import("../setup/ImportQuestions").then((all) => all.ImportQuestions),
  { loading: () => <Skeleton className="rounded-box h-60" /> },
);

function QuestionRow({
  question,
  isArchived,
  onOpen,
}: {
  question: Listed;
  isArchived: boolean;
  onOpen: () => void;
}) {
  const { id, kind, text, topic, tests, points, isMine, author } = question;
  const utils = api.useUtils();
  const archive = api.questions.archive.useMutation({
    onSuccess: () => void utils.questions.invalidate(),
    onError: (error) => toast.failed("put it away", error),
  });
  const put = (next: boolean) =>
    archive.mutate(
      { ids: [id], isArchived: next },
      {
        onSuccess: () =>
          toast.done(next ? "Put away" : "It is back in your questions", {
            undo: () => archive.mutate({ ids: [id], isArchived: !next }),
          }),
      },
    );
  return (
    <Row
      className="py-2.5"
      title={
        <button
          type="button"
          onClick={onOpen}
          className="max-w-full cursor-pointer truncate text-left"
        >
          {plainText(text)}
        </button>
      }
      facts={
        <>
          {KIND_WORDS[kind]}
          {topic && <span>{capital(topic)}</span>}
          {tests > 0 ? `In ${plural(tests, "test")}` : "Never used"}
          {!isMine && author && <span>{author}</span>}
        </>
      }
    >
      <span className="text-muted-foreground text-[0.90625rem] tabular-nums">
        {formatMark(points)}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="More"
          className="text-muted-foreground hover:text-foreground -mr-2 grid h-10 w-8 shrink-0 cursor-pointer place-items-center rounded-full"
        >
          <EllipsisVertical className="size-4.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onOpen}>
            <Pencil />
            Open
          </DropdownMenuItem>
          {isMine && (
            <DropdownMenuItem onSelect={() => put(!isArchived)}>
              {isArchived ? <ArchiveRestore /> : <Archive />}
              {isArchived ? "Bring it back" : "Put away"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </Row>
  );
}

function Page(props: {
  page: number;
  filter: ReturnType<typeof filterOf>;
  isArchived: boolean;
  onOpen: (id: string) => void;
}) {
  const { page, filter, isArchived, onOpen } = props;
  const { data, isError, refetch } = api.questions.list.useQuery({
    ...filter,
    isArchived,
    page,
    limit: LIMIT,
  });
  if (!data)
    return isError ? (
      <li className="py-3">
        <LoadError onRetry={() => void refetch()} />
      </li>
    ) : (
      <li aria-hidden className="grid gap-3 py-3">
        {[0, 1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-11" />
        ))}
      </li>
    );
  return data.items.map((question) => (
    <QuestionRow
      key={question.id}
      question={question}
      isArchived={isArchived}
      onOpen={() => onOpen(question.id)}
    />
  ));
}

function Bank({
  bank,
  onOpen,
}: {
  bank: NonNullable<ReturnType<typeof useTopics>>;
  onOpen: (id: string) => void;
}) {
  const [topic, setTopic] = useState("all");
  const [search, setSearch] = useState("");
  const [isArchived, setIsArchived] = useState(false);
  const [pages, setPages] = useState(1);
  const filter = filterOf(topic, useDeferredValue(search));
  const { data: first } = api.questions.list.useQuery({
    ...filter,
    isArchived,
    page: 1,
    limit: LIMIT,
  });
  const total = first?.total ?? 0;
  return (
    <>
      <QuestionFilter
        {...bank}
        topic={topic}
        onTopic={(next) => {
          setTopic(next);
          setPages(1);
        }}
        search={search}
        onSearch={(next) => {
          setSearch(next);
          setPages(1);
        }}
      />
      {first && total === 0 ? (
        <p className="text-muted-foreground py-6">
          {isArchived
            ? "Nothing is put away here."
            : "No question has these words."}
        </p>
      ) : (
        <Rows>
          {Array.from({ length: pages }, (_, index) => (
            <Page
              key={index}
              page={index + 1}
              filter={filter}
              isArchived={isArchived}
              onOpen={onOpen}
            />
          ))}
        </Rows>
      )}
      {pages * LIMIT < total && (
        <Button
          variant="secondary"
          className="mt-3 w-full"
          onClick={() => setPages(pages + 1)}
        >
          Show more of {total.toLocaleString("en-IN")}
        </Button>
      )}
      <button
        type="button"
        onClick={() => {
          setIsArchived(!isArchived);
          setPages(1);
        }}
        className="text-muted-foreground hover:text-foreground text-small mt-5 cursor-pointer font-medium"
      >
        {isArchived ? "Back to your questions" : "What you put away"}
      </button>
    </>
  );
}

/** The questions of the college, for this test and the next ones. */
export default function QuestionList() {
  const router = useRouter();
  const isImporting = useSearchParams().get("add") === "import";
  useHeading(
    isImporting ? "Bring in questions" : "Assignments",
    isImporting ? ALL_QUESTIONS : undefined,
  );
  const bank = useTopics();
  const tests = api.papers.list.useQuery({}).data?.length;
  const [opened, setOpened] = useState<{ id?: string }>();
  const close = () => setOpened(undefined);
  const importing = () => router.push(`${ALL_QUESTIONS}?add=import`);

  if (isImporting)
    return (
      <div className={PAGE}>
        <ImportQuestions
          onTaken={() => undefined}
          onDone={() => router.push(ALL_QUESTIONS)}
        />
      </div>
    );
  return (
    <div className={PAGE}>
      <PhoneTitle>Assignments</PhoneTitle>
      <div className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <WorkTabs value="questions" tests={tests} questions={bank?.total} />
        {bank && bank.total > 0 && (
          <div className="flex gap-2 max-md:w-full max-md:*:flex-1">
            <Button variant="secondary" onClick={importing}>
              <Upload />
              Bring in questions
            </Button>
            <Button variant="secondary" onClick={() => setOpened({})}>
              <Plus />
              New question
            </Button>
          </div>
        )}
      </div>
      {!bank ? (
        <Skeleton className="rounded-box h-60" />
      ) : bank.total === 0 ? (
        <EmptyPage
          thing="memo"
          title="No question yet"
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button
                variant="secondary"
                className="bg-track"
                onClick={importing}
              >
                <Upload />
                Bring in questions
              </Button>
              <Button onClick={() => setOpened({})}>New question</Button>
            </div>
          }
        >
          Questions are kept here for every test and every year. Old ones can
          come from a document or a sheet.
        </EmptyPage>
      ) : (
        <Bank bank={bank} onOpen={(id) => setOpened({ id })} />
      )}
      {opened && (
        <QuestionDialog
          key={opened.id ?? "new"}
          questionId={opened.id}
          onClose={close}
          onSaved={close}
        />
      )}
    </div>
  );
}
