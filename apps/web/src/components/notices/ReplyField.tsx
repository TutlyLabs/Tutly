"use client";

import { useState } from "react";
import { SendHorizontal } from "lucide-react";

import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { api } from "@/trpc/react";

/** Answers a message where it is read. Enter sends, Escape closes. */
export function ReplyField({
  groupId,
  to,
  onSent,
  onClose,
}: {
  groupId: string;
  to: string;
  onSent: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const key = useIdempotencyKey();
  const utils = api.useUtils();
  const { mutate: markRead } = api.chat.markRead.useMutation();
  const send = api.chat.sendMessage.useMutation({
    onSuccess: () => {
      key.done();
      markRead({ groupId }, { onSettled: () => utils.chat.invalidate() });
      onSent(text.trim());
    },
    // It is said below the field.
    onError: () => undefined,
  });
  const submit = () => {
    const content = text.trim();
    if (!content || send.isPending) return;
    send.mutate({
      groupId,
      content,
      idempotencyKey: key.keyFor([groupId, content]),
    });
  };

  return (
    <form
      className="relative z-10 mt-2 w-full"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="bg-soft dark:bg-track focus-within:bg-background flex items-end rounded-[0.8125rem] focus-within:outline-2 focus-within:outline-(--ring)">
        <textarea
          autoFocus
          rows={1}
          maxLength={4000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              // Only the field, not the panel around it.
              event.stopPropagation();
              event.nativeEvent.stopImmediatePropagation();
              onClose();
            }
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              submit();
            }
          }}
          aria-label={`Reply to ${to}`}
          aria-invalid={send.isError || undefined}
          placeholder="Write a reply"
          className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none bg-transparent py-2 pl-3.5 text-[0.90625rem] leading-6 !outline-none max-md:text-base"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={!text.trim() || send.isPending}
          className="bg-primary text-primary-foreground m-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full disabled:cursor-default disabled:opacity-35"
        >
          <SendHorizontal className="size-4.25" aria-hidden />
        </button>
      </div>
      {send.isError && (
        <p role="alert" className="text-danger pt-1.5 text-sm">
          Not sent. Try again.
        </p>
      )}
    </form>
  );
}
