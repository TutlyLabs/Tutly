"use client";

import { useState } from "react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { toast } from "@tutly/ui/toast";

export const MAX_LENGTH = 4_000;

/** One line that grows. What was typed stays when it could not be sent. */
export function AnswerField({
  questionId,
  hint,
  label = "Your answer",
  note,
  autoFocus,
  onSent,
}: {
  questionId: string;
  hint: string;
  label?: string;
  /** What happens with it. Only there while somebody writes. */
  note?: string;
  autoFocus?: boolean;
  onSent?: (text: string) => void;
}) {
  const utils = api.useUtils();
  const [text, setText] = useState("");
  const answer = api.doubts.answer.useMutation({
    onSuccess: async (_, sent) => {
      setText("");
      onSent?.(sent.text);
      await utils.doubts.invalidate();
    },
    onError: (error) => toast.failed("send your answer", error),
  });
  const send = () => {
    if (text.trim() && !answer.isPending) answer.mutate({ questionId, text });
  };
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="focus-within:ring-foreground bg-soft focus-within:bg-background dark:focus-within:bg-raised flex min-h-12 items-end rounded-[1.5rem] pr-1.75 focus-within:ring-2"
      >
        <textarea
          rows={1}
          value={text}
          maxLength={MAX_LENGTH}
          autoFocus={autoFocus}
          aria-label={label}
          placeholder={hint}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey))
              send();
          }}
          className="placeholder:text-muted-foreground field-sizing-content max-h-60 min-w-0 flex-1 resize-none bg-transparent px-4.5 py-3 outline-none! max-md:text-base"
        />
        <Button
          type="submit"
          size="sm"
          variant={text.trim() ? "default" : "secondary"}
          disabled={!text.trim() || answer.isPending}
          className="my-1.75"
        >
          Answer
        </Button>
      </form>
      {note && text.trim() && (
        <p className="text-muted-foreground mt-2.25 pl-4.5 text-sm">{note}</p>
      )}
    </>
  );
}
