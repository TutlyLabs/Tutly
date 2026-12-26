"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import type { RouterOutputs } from "@/trpc/react";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { ROLE_NAMES } from "@/components/chat/chats";
import { MessageText } from "@/components/chat/MessageText";
import { classHref } from "@/components/learn/ClassRow";
import { useHeading } from "@/components/shell/heading";
import { profilePath, profileTarget } from "@/lib/profile-path";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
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
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";
import { formatDurationSeconds } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

type Found = NonNullable<RouterOutputs["doubts"]["getDoubtById"]>;
type Person = Found["doubt"]["user"];

const HOME = "/community";
const MAX_LENGTH = 4_000;

/** One question with its answers. */
export function Question({ id }: { id: string }) {
  const { user } = useAuthSession();
  const router = useRouter();
  const { data, isError, refetch } = api.doubts.getDoubtById.useQuery({ id });
  const groupId = data?.communityGroupId;
  const cls = data?.doubt.class;
  const courseId = data?.doubt.courseId;
  const back =
    cls && courseId
      ? classHref(courseId, cls.id)
      : groupId
        ? `${HOME}?g=${groupId}`
        : HOME;
  useHeading("Question", back);

  if (isError && !data) return <LoadError onRetry={() => void refetch()} />;
  if (data === undefined || !user) return <QuestionSkeleton />;
  if (data === null) {
    return (
      <EmptyPage
        thing="speech"
        title="This question is gone"
        action={
          <Button asChild>
            <Link href={HOME}>Open the community</Link>
          </Button>
        }
      >
        Somebody deleted it, or it belongs to another course.
      </EmptyPage>
    );
  }

  const { doubt } = data;
  const { response: answers, atSec } = doubt;
  const runsCourse = !["STUDENT", "MENTOR"].includes(user.role);
  const mayDelete = (by: Person) => by.id === user.id || runsCourse;
  return (
    <article className="mx-auto max-w-[73.5rem] lg:pr-[23rem]">
      <div className="flex gap-3 md:gap-3.5">
        <PersonAvatar
          accountId={doubt.user.id}
          src={doubt.user.image}
          size={44}
        />
        <div className="min-w-0 flex-1">
          <Who by={doubt.user} at={doubt.createdAt}>
            {mayDelete(doubt.user) && (
              <Delete questionId={doubt.id} onDone={() => router.push(back)} />
            )}
          </Who>
          {doubt.title && <h1 className="text-title mt-1.5">{doubt.title}</h1>}
          <div className="mt-1 text-[1.0625rem] leading-[1.5]">
            <MessageText content={doubt.description ?? ""} />
          </div>
          {cls && courseId && (
            <Button asChild variant="secondary" size="sm" className="mt-3">
              <Link href={classHref(courseId, cls.id)}>
                {classTitle(cls.title)}
                {atSec !== null && `, at ${formatDurationSeconds(atSec)}`}
              </Link>
            </Button>
          )}
        </div>
      </div>

      <Section
        title={
          answers.length === 0
            ? "No answer yet"
            : answers.length === 1
              ? "1 answer"
              : `${answers.length} answers`
        }
      >
        <ul className="divide-line divide-y">
          {answers.map((answer) => (
            <li key={answer.id} className="flex gap-3 py-4 md:gap-3.5">
              <PersonAvatar
                accountId={answer.user.id}
                src={answer.user.image}
                size={40}
              />
              <div className="min-w-0 flex-1">
                <Who by={answer.user} at={answer.createdAt}>
                  {mayDelete(answer.user) && <Delete answerId={answer.id} />}
                </Who>
                <div className="mt-0.5">
                  <MessageText content={answer.description ?? ""} />
                </div>
              </div>
            </li>
          ))}
        </ul>
        <Answer questionId={doubt.id} />
      </Section>
    </article>
  );
}

function Who({
  by,
  at,
  children,
}: {
  by: Person;
  at: Date;
  children: React.ReactNode;
}) {
  const role = ROLE_NAMES[by.role];
  return (
    <div className="flex items-center gap-2 text-sm">
      <Link
        href={profilePath(by.username)}
        target={profileTarget}
        className="truncate text-base font-semibold underline-offset-3 hover:underline"
      >
        {by.name}
      </Link>
      {role && (
        <span className="bg-soft rounded-md px-1.75 text-xs leading-5 font-medium">
          {role}
        </span>
      )}
      <time
        dateTime={at.toISOString()}
        className="text-muted-foreground shrink-0"
      >
        {capital(dayName(at))}
      </time>
      <span className="ml-auto shrink-0">{children}</span>
    </div>
  );
}

function Answer({ questionId }: { questionId: string }) {
  const utils = api.useUtils();
  const [text, setText] = useState("");
  const answer = api.doubts.answer.useMutation({
    onSuccess: async () => {
      setText("");
      await utils.doubts.invalidate();
    },
    onError: (error) => toast.failed("send your answer", error),
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !answer.isPending) {
          answer.mutate({ questionId, text });
        }
      }}
      className="focus-within:ring-ring bg-soft mt-3 flex min-h-12 items-end rounded-[1.5rem] pr-1.5 focus-within:ring-2"
    >
      <textarea
        rows={1}
        value={text}
        maxLength={MAX_LENGTH}
        aria-label="Your answer"
        placeholder="Write an answer"
        onChange={(event) => setText(event.target.value)}
        className="placeholder:text-muted-foreground field-sizing-content max-h-60 min-w-0 flex-1 resize-none bg-transparent px-4.5 py-3 outline-none! max-md:text-base"
      />
      <Button
        type="submit"
        size="sm"
        disabled={!text.trim() || answer.isPending}
        className="my-1.75"
      >
        Answer
      </Button>
    </form>
  );
}

function Delete({
  onDone,
  ...post
}: { onDone?: () => void } & ({ questionId: string } | { answerId: string })) {
  const utils = api.useUtils();
  const isQuestion = "questionId" in post;
  const done = {
    onSuccess: () => {
      toast.deleted(isQuestion ? "question" : "answer");
      onDone?.();
      void utils.doubts.invalidate();
    },
    onError: () => toast.failed("delete it"),
  };
  const question = api.doubts.deleteQuestion.useMutation(done);
  const answer = api.doubts.deleteAnswer.useMutation(done);
  return (
    <AlertDialog>
      <AlertDialogTrigger className="text-muted-foreground hover:text-foreground relative cursor-pointer font-medium after:absolute after:-inset-2">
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

function QuestionSkeleton() {
  return (
    <div
      aria-busy
      className="mx-auto flex max-w-[73.5rem] gap-3.5 lg:pr-[23rem]"
    >
      <Skeleton className="size-11 shrink-0 rounded-full" />
      <div className="flex-1 space-y-3 pt-1">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
      </div>
    </div>
  );
}
