"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { FileText, Paperclip, X } from "lucide-react";

import { peopleWords } from "@/components/chat/chats";
import { useHeading } from "@/components/shell/heading";
import { PageError } from "@/components/states/PageError";
import { useFileUpload } from "@/components/useFileUpload";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { FileType } from "@tutly/db/browser";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Facts, Panel } from "@tutly/ui/panel";
import { Skeleton } from "@tutly/ui/skeleton";
import { Switch } from "@tutly/ui/switch";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

import type { NoticeOptions, ReaderChoice } from "./words";
import { ReaderField } from "./ReaderField";
import {
  choicesOf,
  NOTICES_HREF,
  readersWords,
  ROLES,
  toReaders,
  withChoice,
} from "./words";

const MAX_TITLE = 120;
const MAX_TEXT = 4_000;
const FILES = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip,.txt";

type Existing = RouterOutputs["collegeNotices"]["one"];

/** One page to write a notice, or to change one that was sent. */
export function NoticePage({ noticeId }: { noticeId: string | null }) {
  useHeading(noticeId ? "Change the notice" : "New notice", NOTICES_HREF);
  const options = api.collegeNotices.options.useQuery();
  const existing = api.collegeNotices.one.useQuery(
    { id: noticeId ?? "" },
    { enabled: noticeId !== null, staleTime: 0, gcTime: 0 },
  );
  const failed = [options, existing].find((query) => query.isError);
  const isReady = options.data && (noticeId === null || existing.data);
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <h1 className="sr-only">
        {noticeId ? "Change the notice" : "New notice"}
      </h1>
      {failed && !isReady ? (
        <PageError error={failed.error} onRetry={() => void failed.refetch()} />
      ) : isReady ? (
        <NoticeForm options={options.data} existing={existing.data} />
      ) : (
        <FormSkeleton />
      )}
    </div>
  );
}

function NoticeForm({
  options,
  existing,
}: {
  options: NoticeOptions;
  existing?: Existing;
}) {
  const id = useId();
  const router = useRouter();
  const utils = api.useUtils();
  const keys = useIdempotencyKey();
  const [chosen, setChosen] = useState<ReaderChoice[]>([]);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [text, setText] = useState(existing?.text ?? "");
  const [file, setFile] = useState<{ id?: string; name: string } | null>(
    existing?.file ?? null,
  );
  const [onPhone, setOnPhone] = useState(true);
  const [isDone, setDone] = useState(false);

  const picker = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, uploadPercent } = useFileUpload({
    fileType: FileType.ATTACHMENT,
  });

  const readers = toReaders(chosen);
  const { data: counts = [], isFetching: isCounting } =
    api.collegeNotices.count.useQuery(readers, {
      enabled: chosen.length > 0,
      placeholderData: keepPreviousData,
    });
  const people = counts.reduce((sum, { count }) => sum + count, 0);

  const isChanged =
    title !== (existing?.title ?? "") ||
    text !== (existing?.text ?? "") ||
    file?.name !== existing?.file?.name ||
    file?.id !== undefined ||
    chosen.length > 0;
  useLeaveWarning(isChanged && !isDone);

  const finish = (words: string) => {
    setDone(true);
    toast.done(words);
    void utils.chat.list.invalidate();
    void utils.collegeNotices.list.invalidate();
    router.push(NOTICES_HREF);
  };
  const send = api.collegeNotices.send.useMutation({
    onSuccess: () => {
      keys.done();
      finish(`Sent to ${peopleWords(people)}`);
    },
    onError: (error) => toast.failed("send the notice", error),
  });
  const change = api.collegeNotices.change.useMutation({
    onSuccess: () => finish("Notice changed"),
    onError: (error) => toast.failed("change the notice", error),
  });
  const isSaving = send.isPending || change.isPending;

  const missing = isUploading
    ? "Wait until the file is uploaded"
    : !existing && chosen.length === 0
      ? "Choose who reads it"
      : !title.trim()
        ? "Give it a title"
        : !text.trim()
          ? "Write the text"
          : !existing && !isCounting && people === 0
            ? "Nobody is in this course or role"
            : null;
  const submit = () => {
    if (missing) {
      toast.check(missing);
      return;
    }
    const words = { title: title.trim(), text: text.trim() };
    if (existing) {
      // Without a word about the file it stays as it is.
      const fileId = file ? file.id : null;
      change.mutate({ ...words, id: existing.id, fileId });
      return;
    }
    const notice = {
      ...{ ...words, readers, fileId: file?.id },
      onPhone: onPhone && options.canRing,
    };
    send.mutate({ ...notice, idempotencyKey: keys.keyFor(notice) });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSaving) submit();
      }}
      className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-9 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
    >
      <div className="grid content-start gap-6">
        <div>
          <Label id={`${id}-readers`}>Who reads it</Label>
          <div className="mt-2">
            {existing ? (
              <p className="text-muted-foreground">
                {readersWords(existing, options.courses)}
              </p>
            ) : (
              <ReaderField
                labelId={`${id}-readers`}
                choices={choicesOf(options.courses)}
                chosen={chosen}
                onAdd={(choice) => setChosen((now) => withChoice(now, choice))}
                onRemove={(key) =>
                  setChosen((now) => now.filter((item) => item.key !== key))
                }
              />
            )}
          </div>
        </div>
        <div>
          <Label htmlFor={`${id}-title`}>Title</Label>
          <Input
            id={`${id}-title`}
            value={title}
            maxLength={MAX_TITLE}
            autoComplete="off"
            onChange={(event) => setTitle(event.target.value)}
            className="mt-2"
          />
        </div>
        <div>
          <Label htmlFor={`${id}-text`}>Text</Label>
          <Textarea
            id={`${id}-text`}
            value={text}
            maxLength={MAX_TEXT}
            onChange={(event) => setText(event.target.value)}
            className="mt-2 min-h-37.5"
          />
        </div>
        <div>
          <input
            ref={picker}
            type="file"
            accept={FILES}
            className="hidden"
            aria-label="A file for the notice"
            onChange={async ({ target }) => {
              const [picked] = target.files ?? [];
              target.value = "";
              if (!picked) return;
              const stored = await uploadFile(picked);
              if (stored) setFile({ id: stored.id, name: stored.name });
            }}
          />
          {file && !isUploading ? (
            <p className="bg-panel flex max-w-95 items-center gap-3 rounded-xl py-2 pr-2 pl-3.5">
              <FileText className="size-5.5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-[550]">
                {file.name}
              </span>
              <button
                type="button"
                onClick={() => setFile(null)}
                aria-label="Take the file out"
                className="text-muted-foreground hover:text-foreground grid size-9 cursor-pointer place-items-center rounded-full"
              >
                <X className="size-4.5" aria-hidden />
              </button>
            </p>
          ) : (
            <Button
              type="button"
              variant="secondary"
              disabled={isUploading}
              onClick={() => picker.current?.click()}
            >
              <Paperclip aria-hidden />
              {isUploading ? `Uploading, ${uploadPercent ?? 0}%` : "Add a file"}
            </Button>
          )}
        </div>
      </div>
      <aside>
        <Panel
          title={
            existing
              ? "Sent already"
              : chosen.length === 0
                ? "Nobody yet"
                : peopleWords(people)
          }
        >
          {existing ? (
            <p className="text-muted-foreground">
              Whoever has it reads the new words. They do not get a second
              notification.
            </p>
          ) : chosen.length === 0 ? (
            <p className="text-muted-foreground">
              Here you see how many people it reaches.
            </p>
          ) : (
            <Facts
              items={counts.map(({ role, count }) => ({
                name: ROLES[role],
                value: count.toLocaleString("en-IN"),
              }))}
            />
          )}
          {!existing && options.canRing && (
            <Label className="mt-3 flex justify-between gap-3">
              Notification on the phone
              <Switch checked={onPhone} onCheckedChange={setOnPhone} />
            </Label>
          )}
          <Button type="submit" className="mt-5 w-full" disabled={isSaving}>
            {existing ? "Save" : "Send"}
          </Button>
          {!existing && (
            <p className="text-muted-foreground text-small mt-3 text-center text-balance">
              You can still change or delete it after sending.
            </p>
          )}
        </Panel>
      </aside>
    </form>
  );
}

/** Closing the window would lose what was written. */
function useLeaveWarning(isOn: boolean) {
  useEffect(() => {
    if (!isOn) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isOn]);
}

function FormSkeleton() {
  return (
    <div
      aria-busy
      className="grid gap-x-10 gap-y-9 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
    >
      <div className="grid content-start gap-6">
        {["h-11.5", "h-11.5", "h-37.5"].map((height, index) => (
          <div key={index} className="space-y-2.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className={`w-full ${height}`} />
          </div>
        ))}
      </div>
      <Skeleton className="rounded-panel h-52" />
    </div>
  );
}
