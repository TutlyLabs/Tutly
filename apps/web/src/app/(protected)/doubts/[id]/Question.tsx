"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  ChevronRight,
  EllipsisVertical,
  Pencil,
  Play,
  Trash2,
} from "lucide-react";

import type { RouterOutputs } from "@/trpc/react";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { ROLE_NAMES } from "@/components/chat/chats";
import { MessageLine, MessageText } from "@/components/chat/MessageText";
import { classHref } from "@/components/learn/ClassRow";
import { AnswerField, MAX_LENGTH } from "@/components/questions/AnswerField";
import {
  answerHint,
  answerWords,
  askedAt,
  isTitle,
  QUESTIONS_HREF,
  secondHref,
} from "@/components/questions/words";
import { useHeading } from "@/components/shell/heading";
import { firstName } from "@/lib/first-name";
import { profilePath, profileTarget } from "@/lib/profile-path";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { RowMark } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { cn, formatDurationSeconds } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

type Found = NonNullable<RouterOutputs["doubts"]["getDoubtById"]>;
type Person = Found["doubt"]["user"];
type Post = { kind: "question" | "answer"; id: string; text: string };

const HOME = "/community";
const MAX_OTHERS = 3;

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
  const { response: answers, course, title } = doubt;
  const runsCourse = !["STUDENT", "MENTOR"].includes(user.role);
  const isOwn = doubt.user.id === user.id;
  const text = [title?.trim(), doubt.description?.trim()]
    .filter(Boolean)
    .join("\n\n");
  const menu = (by: Person, post: Post, onDeleted?: () => void) => (
    <PostMenu
      post={post}
      mayChange={by.id === user.id}
      mayDelete={by.id === user.id || runsCourse}
      onDeleted={onDeleted}
    />
  );
  return (
    <div className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-9 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <article>
        <div className="flex gap-3 md:gap-4">
          <PersonAvatar
            accountId={doubt.user.id}
            src={doubt.user.image}
            size={44}
          />
          <div className="min-w-0 flex-1">
            <Who by={doubt.user} at={doubt.createdAt}>
              <Save userId={user.id} questionId={doubt.id} />
              {menu(doubt.user, { kind: "question", id: doubt.id, text }, () =>
                router.push(back),
              )}
            </Who>
            {isTitle(text) ? (
              <h1 className="mt-1 max-w-[44ch] text-[1.1875rem] leading-[1.42] font-[550] tracking-[-0.02em] break-words md:text-[1.3125rem]">
                <MessageLine content={text} />
              </h1>
            ) : (
              <>
                <h1 className="sr-only">Question of {doubt.user.name}</h1>
                <div className="mt-1 max-w-[64ch] space-y-2 text-[1.0625rem] leading-[1.5]">
                  <MessageText content={text} />
                </div>
              </>
            )}
            {cls && course && (
              <AskedIn
                courseId={course.id}
                course={course.title}
                cls={cls}
                number={data.classNumber}
                atSec={doubt.atSec}
              />
            )}
          </div>
        </div>

        <Section title={answerWords(answers.length)}>
          <ul className="divide-line divide-y">
            {answers.map((answer) => (
              <li key={answer.id} className="flex gap-4 py-4.25 md:gap-5">
                <PersonAvatar
                  accountId={answer.user.id}
                  src={answer.user.image}
                  size={40}
                />
                <div className="min-w-0 flex-1">
                  <Who by={answer.user} at={answer.createdAt}>
                    {menu(answer.user, {
                      kind: "answer",
                      id: answer.id,
                      text: answer.description ?? "",
                    })}
                  </Who>
                  <div className="mt-0.5 max-w-[64ch] space-y-2 leading-[1.55]">
                    <MessageText content={answer.description ?? ""} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {answers.length === 0 && isOwn && course && (
            <p className="text-muted-foreground mb-3 max-w-[56ch]">
              {course.createdBy.name} sees it on the home until somebody who
              teaches has answered. You get a notification then.
            </p>
          )}
          <div className="mt-3.5 flex gap-5">
            <PersonAvatar
              accountId={user.id}
              src={user.image ?? null}
              size={40}
              className="max-md:hidden"
            />
            <div className="min-w-0 flex-1">
              <AnswerField
                questionId={doubt.id}
                hint={answerHint({
                  isOwn,
                  answers: answers.length,
                  teaches: user.role !== "STUDENT",
                })}
              />
              {!isOwn && course && (
                <p className="text-muted-foreground mt-2.25 pl-4.5 text-sm">
                  {firstName(doubt.user.name)} gets a notification. Everybody in{" "}
                  {course.title} can read it.
                </p>
              )}
            </div>
          </div>
        </Section>
      </article>
      <aside>
        {runsCourse ? (
          <StillOpen exceptId={doubt.id} />
        ) : (
          cls && courseId && <AlsoAsked classId={cls.id} exceptId={doubt.id} />
        )}
      </aside>
    </div>
  );
}

function AskedIn({
  courseId,
  course,
  cls,
  number,
  atSec,
}: {
  courseId: string;
  course: string;
  cls: { id: string; title: string };
  number: number | null;
  atSec: number | null;
}) {
  const time = atSec ? formatDurationSeconds(atSec) : null;
  return (
    <div
      data-slot="panel"
      className="bg-panel mt-4.5 flex items-center gap-3.5 rounded-[1.125rem] px-3.5 py-2.75 max-md:-ml-14"
    >
      <RowMark className="bg-track">{number ?? <Play aria-hidden />}</RowMark>
      <p className="min-w-0 flex-1 leading-[1.35]">
        <b className="block truncate font-semibold">{classTitle(cls.title)}</b>
        <span className="text-muted-foreground block truncate text-sm">
          {course}
        </span>
      </p>
      <Button asChild variant="secondary" size="sm" className="bg-track">
        <Link
          href={secondHref(courseId, cls.id, atSec)}
          aria-label={time ? `Watch from ${time}` : `Open ${cls.title}`}
        >
          {time ? (
            <>
              <Play className="fill-current" aria-hidden />
              <span className="max-md:hidden">Watch from</span>
              {time}
            </>
          ) : (
            "Open"
          )}
        </Link>
      </Button>
    </div>
  );
}

function Save({ userId, questionId }: { userId: string; questionId: string }) {
  const utils = api.useUtils();
  const { data } = api.bookmarks.getBookmark.useQuery({
    userId,
    objectId: questionId,
  });
  const toggle = api.bookmarks.toggleBookmark.useMutation({
    onError: () => toast.failed("save the bookmark"),
    onSettled: () => utils.bookmarks.invalidate(),
  });
  const isSaved = toggle.isPending ? !data : !!data;
  return (
    <button
      type="button"
      aria-pressed={isSaved}
      aria-label="Bookmark"
      disabled={toggle.isPending || data === undefined}
      onClick={() =>
        toggle.mutate({
          objectId: questionId,
          category: "DOUBT",
          causedObjects: { doubtId: questionId },
        })
      }
      className={ROUND}
    >
      <Bookmark
        className={cn("size-4.75", isSaved && "text-foreground fill-current")}
        aria-hidden
      />
    </button>
  );
}

/** What else was asked about the class. Nothing there, no panel. */
function AlsoAsked({
  classId,
  exceptId,
}: {
  classId: string;
  exceptId: string;
}) {
  const { data } = api.doubts.ofClass.useQuery({
    classId,
    page: 1,
    limit: MAX_OTHERS + 1,
  });
  const others = (data?.items ?? []).filter(({ id }) => id !== exceptId);
  if (others.length === 0) return null;
  return (
    <Panel title="Also asked about this class">
      <Others
        questions={others.slice(0, MAX_OTHERS).map((question) => ({
          id: question.id,
          text: question.title?.trim() ? question.title : question.text,
          facts: answerWords(question.answers.length),
        }))}
      />
    </Panel>
  );
}

/** For a teacher, so that one question leads to the next. */
function StillOpen({ exceptId }: { exceptId: string }) {
  const { data } = api.home.allQuestions.useQuery({ limit: MAX_OTHERS + 1 });
  const others = (data?.items ?? []).filter(({ id }) => id !== exceptId);
  if (others.length === 0) return null;
  return (
    <Panel
      title={
        <Link
          href={QUESTIONS_HREF}
          className="flex items-center justify-between"
        >
          Still without an answer
          <ChevronRight
            className="text-muted-foreground size-4.5"
            aria-hidden
          />
        </Link>
      }
    >
      <Others
        questions={others.slice(0, MAX_OTHERS).map((question) => ({
          id: question.id,
          text: question.text,
          facts: `${question.person.name}, ${dayName(question.askedAt)}`,
        }))}
      />
    </Panel>
  );
}

const Others = ({
  questions,
}: {
  questions: { id: string; text: string; facts: string }[];
}) => (
  <ul className="divide-line -mb-1.5 divide-y">
    {questions.map(({ id, text, facts }) => (
      <li key={id} className="relative py-2.75 leading-[1.4]">
        <Link
          href={`/doubts/${id}`}
          className="line-clamp-3 text-[0.9375rem] font-[550] after:absolute after:inset-0"
        >
          {text}
        </Link>
        <span className="text-muted-foreground mt-px block text-sm">
          {facts}
        </span>
      </li>
    ))}
  </ul>
);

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
    <div className="flex min-h-6 items-center gap-2 text-sm">
      <Link
        href={profilePath(by.username)}
        target={profileTarget}
        className="truncate text-base font-semibold underline-offset-3 hover:underline"
      >
        {by.name}
      </Link>
      {role && (
        <span className="bg-soft shrink-0 rounded-md px-1.75 text-xs leading-5 font-medium">
          {role}
        </span>
      )}
      <time
        dateTime={at.toISOString()}
        className="text-muted-foreground min-w-0 truncate"
      >
        {askedAt(at)}
      </time>
      <span className="-my-1.5 -mr-1.5 ml-auto flex shrink-0">{children}</span>
    </div>
  );
}

const ROUND =
  "text-muted-foreground hover:text-foreground hover:bg-soft grid size-8.5 cursor-pointer place-items-center rounded-full transition-colors duration-150";

function PostMenu({
  post,
  mayChange,
  mayDelete,
  onDeleted,
}: {
  post: Post;
  mayChange: boolean;
  mayDelete: boolean;
  onDeleted?: () => void;
}) {
  const [step, setStep] = useState<"change" | "delete" | null>(null);
  if (!mayChange && !mayDelete) return null;
  const close = () => setStep(null);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label="More" className={ROUND}>
          <EllipsisVertical className="size-4.5" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {mayChange && (
            <DropdownMenuItem onSelect={() => setStep("change")}>
              <Pencil aria-hidden />
              Edit
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setStep("delete")}
          >
            <Trash2 aria-hidden />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={step !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent className="sm:max-w-md">
          {step === "change" ? (
            <Change post={post} onClose={close} />
          ) : (
            <Delete post={post} onClose={close} onDeleted={onDeleted} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Change({ post, onClose }: { post: Post; onClose: () => void }) {
  const utils = api.useUtils();
  const [text, setText] = useState(post.text);
  const change = api.doubts.change.useMutation({
    onSuccess: () => {
      toast.saved(post.kind);
      onClose();
      void utils.doubts.invalidate();
    },
    onError: (error) => toast.failed("save it", error),
  });
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (!change.isPending) {
          change.mutate({ kind: post.kind, id: post.id, text });
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {post.kind === "question" ? "Edit your question" : "Edit your answer"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Everybody reads the new words.
        </DialogDescription>
      </DialogHeader>
      <Textarea
        value={text}
        maxLength={MAX_LENGTH}
        aria-label={capital(post.kind)}
        onChange={(event) => setText(event.target.value)}
        className="max-h-[50dvh] min-h-30"
      />
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={
            !text.trim() || text.trim() === post.text.trim() || change.isPending
          }
        >
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

function Delete({
  post: { kind, id },
  onClose,
  onDeleted,
}: {
  post: Post;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const utils = api.useUtils();
  const done = {
    onSuccess: () => {
      toast.deleted(kind);
      onClose();
      onDeleted?.();
      void utils.doubts.invalidate();
    },
    onError: () => toast.failed("delete it"),
  };
  const question = api.doubts.deleteQuestion.useMutation(done);
  const answer = api.doubts.deleteAnswer.useMutation(done);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Delete this {kind}?</DialogTitle>
        <DialogDescription>
          {kind === "question" && "Its answers go with it. "}
          This cannot be undone.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Keep it
        </Button>
        <Button
          disabled={question.isPending || answer.isPending}
          onClick={() =>
            kind === "question"
              ? question.mutate({ questionId: id })
              : answer.mutate({ answerId: id })
          }
        >
          Delete
        </Button>
      </DialogFooter>
    </>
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
        <Skeleton className="h-6 w-4/5" />
        <Skeleton className="h-16 w-full rounded-[1.125rem]" />
      </div>
    </div>
  );
}
