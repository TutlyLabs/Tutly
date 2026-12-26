"use client";

import { useState } from "react";

import { useSecond } from "@/components/player/context";
import { TimeButton } from "@/components/player/TimeButton";
import type { SessionUser } from "@/lib/auth";
import { capital, dayName } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Section, SectionAction } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";
import { cn, formatDurationSeconds } from "@tutly/utils";

export type Question = RouterOutputs["doubts"]["ofClass"]["items"][number];
type Answer = Question["answers"][number];

const PAGE = 10;
const MAX_SHOWN = 100;
export const ROLES: Partial<Record<string, string>> = {
  INSTRUCTOR: "Instructor",
  ADMIN: "Instructor",
  MENTOR: "Mentor",
};

/** While a class runs, new questions show up by themselves. */
const LIVE_MS = 8_000;

export const useQuestions = (classId: string, limit = PAGE, isLive = false) =>
  api.doubts.ofClass.useQuery(
    { classId, page: 1, limit },
    {
      placeholderData: (before) => before,
      refetchInterval: isLive && LIVE_MS,
    },
  );

/** The text, and the moment somebody began to write it. */
export function useAsk(classId: string, knowsTime: boolean) {
  const utils = api.useUtils();
  const now = useSecond(knowsTime);
  const [text, setText] = useState("");
  const [begunAt, setBegunAt] = useState(0);
  const [hasTime, setHasTime] = useState(true);
  const ask = api.doubts.ask.useMutation({
    onSuccess: async () => {
      setText("");
      setHasTime(true);
      await utils.doubts.ofClass.invalidate({ classId });
    },
    onError: () => toast.failed("send your question"),
  });
  const atSec = (hasTime && (text ? begunAt : now)) || null;
  return {
    text,
    atSec,
    isSending: ask.isPending,
    withoutTime: () => setHasTime(false),
    change: (next: string) => {
      if (!text) setBegunAt(now);
      setText(next);
    },
    send: () => {
      if (!text.trim() || ask.isPending) return;
      ask.mutate({ classId, text, atSec: atSec ?? undefined });
    },
  };
}

/** Enter sends, with Shift it begins a new line. */
export const sendOnEnter =
  (send: () => void) => (event: React.KeyboardEvent) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    send();
  };

/** The answer to show first: from those who teach, or else the first one. */
export const bestAnswer = (answers: readonly Answer[]) =>
  answers.find(({ by }) => ROLES[by.role] !== undefined) ?? answers[0];

export function Questions({
  classId,
  user,
  knowsTime,
  canJump,
  isStaff = false,
  canManage = false,
  isLive,
  className,
}: {
  classId: string;
  user: SessionUser;
  /** The player says where it is, so a question can carry the time. */
  knowsTime: boolean;
  canJump: boolean;
  /** Answers and does not ask. */
  isStaff?: boolean;
  /** Runs the course, and can delete everything. */
  canManage?: boolean;
  isLive?: boolean;
  className?: string;
}) {
  const [limit, setLimit] = useState(PAGE);
  const { data } = useQuestions(classId, limit, isLive);
  const rest = data ? data.total - data.items.length : 0;
  return (
    <Section title="Questions" className={className}>
      {!isStaff && <Ask classId={classId} user={user} knowsTime={knowsTime} />}
      {data?.total === 0 && isStaff && (
        <p className="text-muted-foreground">Nobody has asked yet.</p>
      )}
      <ul className="divide-line divide-y">
        {data?.items.map((question) => (
          <QuestionRow
            key={question.id}
            question={question}
            classId={classId}
            user={user}
            canJump={canJump}
            isStaff={isStaff}
            canManage={canManage}
          />
        ))}
      </ul>
      {rest > 0 && limit < MAX_SHOWN && (
        <SectionAction onClick={() => setLimit((now) => now + PAGE)}>
          Show {Math.min(rest, PAGE)} more
        </SectionAction>
      )}
    </Section>
  );
}

const FIELD =
  "bg-soft placeholder:text-muted-foreground field-sizing-content max-h-40 min-w-0 flex-1 resize-none px-4.5 outline-none!";

function Ask({
  classId,
  user,
  knowsTime,
}: {
  classId: string;
  user: SessionUser;
  knowsTime: boolean;
}) {
  const { text, atSec, isSending, withoutTime, change, send } = useAsk(
    classId,
    knowsTime,
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className="mb-2.5 flex gap-3"
    >
      <PersonAvatar accountId={user.id} src={user.image} size={40} />
      <div className="focus-within:ring-ring bg-soft flex min-h-11 min-w-0 flex-1 flex-wrap items-center rounded-[1.375rem] pr-1.75 focus-within:ring-2">
        <textarea
          rows={1}
          value={text}
          maxLength={4000}
          aria-label="Ask about this class"
          placeholder="Ask about this class"
          onChange={(event) => change(event.target.value)}
          onKeyDown={sendOnEnter(send)}
          className={cn(FIELD, "rounded-[1.375rem] py-2.5")}
        />
        {atSec !== null && (
          <button
            type="button"
            aria-label={`About ${formatDurationSeconds(atSec)}. Remove the time`}
            onClick={withoutTime}
            className="bg-background cursor-pointer rounded-full px-2.75 py-1 text-[0.84375rem] font-semibold tabular-nums"
          >
            At {formatDurationSeconds(atSec)}
          </button>
        )}
        {text.trim() && (
          <Button
            type="submit"
            size="sm"
            disabled={isSending}
            className="ml-1.5"
          >
            Ask
          </Button>
        )}
      </div>
    </form>
  );
}

function QuestionRow({
  question,
  classId,
  user,
  canJump,
  isStaff,
  canManage,
}: {
  question: Question;
  classId: string;
  user: SessionUser;
  canJump: boolean;
  isStaff: boolean;
  canManage: boolean;
}) {
  const { answers, atSec, by, text, title } = question;
  const [isOpen, setIsOpen] = useState(false);
  const best = bestAnswer(answers);
  const shown = isOpen ? answers : best ? [best] : [];
  const count = answers.length;
  return (
    <li className="flex gap-3 py-4">
      <PersonAvatar accountId={by.id} src={by.image} size={40} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <b className="truncate font-semibold">{by.name}</b>
          {atSec !== null && (
            <TimeButton
              second={atSec}
              canJump={canJump}
              className="rounded-md text-[0.8125rem]"
            />
          )}
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen(!isOpen)}
            className={cn(
              "relative ml-auto shrink-0 cursor-pointer text-[0.84375rem] after:absolute after:-inset-2",
              isStaff && count === 0
                ? "bg-soft hover:bg-track rounded-full px-3.5 py-1.5 font-semibold"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {isOpen
              ? "Close"
              : count > 0
                ? `${count} ${count === 1 ? "answer" : "answers"}`
                : "Answer"}
          </button>
        </p>
        {title && <p className="font-semibold">{title}</p>}
        <p className="break-words whitespace-pre-line">{text}</p>
        {isOpen && (
          <Small
            at={question.at}
            onDelete={
              (canManage || by.id === user.id) && (
                <Delete classId={classId} questionId={question.id} />
              )
            }
          />
        )}
        {shown.map((answer) => (
          <div
            key={answer.id}
            className="bg-panel mt-3 flex gap-2.5 rounded-xl p-3.5"
          >
            <PersonAvatar
              accountId={answer.by.id}
              src={answer.by.image}
              size={28}
            />
            <div className="min-w-0 flex-1">
              <p>
                <b className="font-semibold">{answer.by.name}</b>{" "}
                {ROLES[answer.by.role] && (
                  <span className="bg-track rounded-md px-1.5 py-0.5 text-[0.8125rem] font-medium">
                    {ROLES[answer.by.role]}
                  </span>
                )}
              </p>
              <p className="break-words whitespace-pre-line">{answer.text}</p>
              {isOpen && (
                <Small
                  at={answer.at}
                  onDelete={
                    (canManage || answer.by.id === user.id) && (
                      <Delete classId={classId} answerId={answer.id} />
                    )
                  }
                />
              )}
            </div>
          </div>
        ))}
        {isOpen && <Reply classId={classId} questionId={question.id} />}
      </div>
    </li>
  );
}

const Small = ({ at, onDelete }: { at: Date; onDelete: React.ReactNode }) => (
  <p className="text-muted-foreground mt-1 flex gap-3 text-[0.8125rem]">
    {capital(dayName(at))}
    {onDelete}
  </p>
);

function Reply({
  classId,
  questionId,
}: {
  classId: string;
  questionId: string;
}) {
  const utils = api.useUtils();
  const [text, setText] = useState("");
  const answer = api.doubts.answer.useMutation({
    onSuccess: async () => {
      setText("");
      await utils.doubts.ofClass.invalidate({ classId });
    },
    onError: () => toast.failed("send your answer"),
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) answer.mutate({ questionId, text });
      }}
      className="focus-within:ring-ring bg-soft mt-3 flex min-h-10.5 items-end rounded-[1.375rem] pr-1.25 focus-within:ring-2"
    >
      <textarea
        rows={1}
        autoFocus
        value={text}
        maxLength={4000}
        aria-label="Your answer"
        placeholder="Your answer"
        onChange={(event) => setText(event.target.value)}
        className={cn(FIELD, "rounded-[1.375rem] py-2.25")}
      />
      <Button
        type="submit"
        size="sm"
        disabled={!text.trim() || answer.isPending}
        className="my-1.25"
      >
        Answer
      </Button>
    </form>
  );
}

function Delete({
  classId,
  ...post
}: { classId: string } & ({ questionId: string } | { answerId: string })) {
  const utils = api.useUtils();
  const done = {
    onSuccess: () => utils.doubts.ofClass.invalidate({ classId }),
    onError: () => toast.failed("delete it"),
  };
  const question = api.doubts.deleteQuestion.useMutation(done);
  const answer = api.doubts.deleteAnswer.useMutation(done);
  const isQuestion = "questionId" in post;
  return (
    <AlertDialog>
      <AlertDialogTrigger className="hover:text-foreground cursor-pointer font-medium">
        Delete
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isQuestion ? "Delete this question?" : "Delete this answer?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isQuestion
              ? "Its answers go with it. This cannot be undone."
              : "This cannot be undone."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              isQuestion ? question.mutate(post) : answer.mutate(post)
            }
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
