"use client";

import { useEffect, useRef } from "react";
import { Check, Send } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { formatDurationSeconds } from "@tutly/utils";

import {
  bestAnswer,
  ROLES,
  sendOnEnter,
  useAsk,
  useQuestions,
  type Question,
} from "./Questions";

const LATEST = 50;

/** Beside a class that runs now: the newest question stands at the bottom. */
export function LiveQuestions({
  classId,
  teacherName,
}: {
  classId: string;
  teacherName: string;
}) {
  const { data } = useQuestions(classId, LATEST, true);
  const { text, isSending, change, send } = useAsk(classId, true);
  const end = useRef<HTMLDivElement>(null);
  const count = data?.items.length ?? 0;
  useEffect(() => {
    // Only the list may move, not the page.
    const list = end.current?.closest("[role=tabpanel]");
    if (count > 0 && list) list.scrollTop = list.scrollHeight;
  }, [count]);

  return (
    <div className="flex flex-1 flex-col">
      {data?.total === 0 && (
        <p className="text-muted-foreground m-auto max-w-58 py-8 text-center">
          <b className="text-foreground text-item block">No question yet</b>
          {teacherName} sees yours at once.
        </p>
      )}
      <ul className="flex flex-col gap-4">
        {[...(data?.items ?? [])].reverse().map((question) => (
          <LiveQuestion key={question.id} question={question} />
        ))}
      </ul>
      <div ref={end} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="bg-panel sticky -bottom-3.5 mt-auto -mb-3.5 pt-3.5 pb-3.5"
      >
        <div className="bg-background focus-within:ring-ring flex items-end rounded-[1.375rem] pr-1 focus-within:ring-2">
          <textarea
            rows={1}
            value={text}
            maxLength={4000}
            aria-label={`Ask ${teacherName}`}
            placeholder={`Ask ${teacherName}`}
            onChange={(event) => change(event.target.value)}
            onKeyDown={sendOnEnter(send)}
            className="placeholder:text-muted-foreground field-sizing-content max-h-32 min-w-0 flex-1 resize-none bg-transparent py-2.5 pr-2 pl-4 outline-none! max-md:text-base"
          />
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            aria-label="Send"
            disabled={!text.trim() || isSending}
            className="my-0.5"
          >
            <Send />
          </Button>
        </div>
      </form>
    </div>
  );
}

function LiveQuestion({
  question: { by, atSec, text, answers },
}: {
  question: Question;
}) {
  const best = bestAnswer(answers);
  const answer = best && ROLES[best.by.role] ? best : null;
  return (
    <li className="flex gap-2.5 leading-[1.4]">
      <PersonAvatar accountId={by.id} src={by.image} size={30} />
      <div className="min-w-0 flex-1">
        <p className="break-words whitespace-pre-line">
          <b className="font-semibold">{by.name}</b>
          {atSec !== null && (
            <time className="text-muted-foreground ml-1.75 text-[0.8125rem]">
              {formatDurationSeconds(atSec)}
            </time>
          )}
          <span className="block">{text}</span>
        </p>
        {answer && (
          <p className="text-muted-foreground mt-0.75 flex gap-1.25 text-[0.84375rem]">
            <Check className="mt-0.75 size-3.5 shrink-0" aria-hidden />
            <span className="line-clamp-3 min-w-0">
              {answer.by.name}: {answer.text}
            </span>
          </p>
        )}
      </div>
    </li>
  );
}
