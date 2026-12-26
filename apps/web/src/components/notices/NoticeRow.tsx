"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import type { Notice, NoticeWords } from "./words";
import { ReplyField } from "./ReplyField";
import { useSeen } from "./use-notices";
import { noticeTime, noticeWords } from "./words";

const FROM_PEOPLE = ["message", "mention", "marked", "recording"];
/** Worth a button of its own in the narrow panel, while the row is new. */
const NEXT_STEPS = ["Watch", "Start", "Continue"];

export function NoticeRow({
  notice,
  showCourse,
  inPanel,
  onSeen,
  onOpen,
}: {
  notice: Notice;
  /** For somebody with more than one course. */
  showCourse: boolean;
  /** The narrow panel under the bell. */
  inPanel?: boolean;
  onSeen: (ids: string[]) => void;
  onOpen?: () => void;
}) {
  const [isReplying, setReplying] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const { unread, ids, at, person, content } = notice;
  const { text, facts, quote, href, action } = noticeWords(
    notice,
    // The narrow panel shows the mark of the course already.
    showCourse && !inPanel,
  );
  const ref = useSeen(unread && !isReplying ? () => onSeen(ids) : null);
  const chatId = "groupId" in content ? content.groupId : null;
  const name = person?.name ?? "this message";

  const link = {
    onClick: () => {
      onSeen(ids);
      onOpen?.();
    },
    ...(href?.startsWith("https:") && {
      target: "_blank",
      rel: "noopener noreferrer",
    }),
  };
  /** The row leads there as well, so only "Reply" is a stop for the keyboard. */
  const button = (className?: string) => {
    if (action === "Reply") {
      if (!chatId || isReplying || sent !== null) return null;
      return (
        <Button
          variant="secondary"
          size="sm"
          className={cn("relative z-10", className)}
          onClick={() => setReplying(true)}
          aria-label={`Reply to ${name}`}
        >
          Reply
        </Button>
      );
    }
    if (!action || !href) return null;
    if (inPanel && !(unread && NEXT_STEPS.includes(action))) return null;
    return (
      <Button
        asChild
        variant="secondary"
        size="sm"
        className={cn("relative z-10", className)}
      >
        <Link href={href} {...link} tabIndex={-1} aria-hidden>
          {action}
        </Link>
      </Button>
    );
  };
  const time = (
    <time
      dateTime={at.toISOString()}
      className="text-muted-foreground block text-[0.84375rem] leading-[1.3125rem] whitespace-nowrap"
    >
      {noticeTime(at)}
    </time>
  );

  return (
    <li
      ref={ref}
      className={cn(
        "relative flex items-start gap-3",
        inPanel
          ? "has-[a[data-row]:hover]:bg-soft -mx-2.5 rounded-xl px-2.5 py-2.5 dark:has-[a[data-row]:hover]:bg-white/6"
          : "py-3.5 md:gap-4",
      )}
    >
      <Lead notice={notice} />
      <div className="flex min-h-10 min-w-0 flex-1 flex-col items-start justify-center">
        <p className="text-muted-foreground max-w-full text-[0.9375rem] leading-[1.4]">
          {href ? (
            <Link
              href={href}
              {...link}
              data-row
              className="after:absolute after:inset-0 after:rounded-xl"
            >
              <Words text={text} isNew={unread} />
            </Link>
          ) : (
            <Words text={text} isNew={unread} />
          )}
        </p>
        {facts.length > 0 && (
          <Parts
            className={cn(
              "text-muted-foreground text-small max-w-full",
              !inPanel && "max-md:hidden",
            )}
          >
            {facts}
          </Parts>
        )}
        {!inPanel && action !== "Reply" && (
          <Parts className="text-muted-foreground text-small max-w-full md:hidden">
            {/* The mark says the course, and a phone has no room for it. */}
            {noticeWords(notice, false).facts}
            {noticeTime(at)}
          </Parts>
        )}
        {(sent ?? quote) && (
          <p className="text-muted-foreground text-small line-clamp-2 break-words">
            {sent === null ? `“${quote}”` : `You: ${sent}`}
          </p>
        )}
        {isReplying && chatId && (
          <ReplyField
            groupId={chatId}
            to={name}
            onSent={(words) => {
              setSent(words);
              setReplying(false);
              onSeen(ids);
            }}
            onClose={() => setReplying(false)}
          />
        )}
        {inPanel
          ? button("mt-2 h-8")
          : action === "Reply" && (
              <div className="mt-2 flex items-center gap-3 md:hidden">
                {button("h-8")}
                {time}
              </div>
            )}
      </div>

      <div
        className={cn(
          "flex shrink-0 items-center gap-3",
          !inPanel && "h-10 max-md:h-auto",
        )}
      >
        <span className={cn(!inPanel && "max-md:hidden")}>{time}</span>
        {!inPanel && <span className="contents max-md:hidden">{button()}</span>}
        <span className={cn("size-2 rounded-full", unread && "bg-foreground")}>
          {unread && <span className="sr-only">New</span>}
        </span>
      </div>
    </li>
  );
}

function Lead({ notice: { content, person, course } }: { notice: Notice }) {
  if (person && FROM_PEOPLE.includes(content.kind)) {
    return <PersonAvatar accountId={person.id} src={person.image} size={40} />;
  }
  if (course) return <SubjectLogo course={course.title} size={40} />;
  return (
    <RowMark>
      <Bell aria-hidden />
    </RowMark>
  );
}

function Words({ text, isNew }: { text: NoticeWords["text"]; isNew: boolean }) {
  return text.map(({ words, strong }, index) => (
    <span
      key={index}
      className={cn(
        "break-words",
        strong && "text-foreground",
        strong && (isNew ? "font-[650]" : "font-[550]"),
      )}
    >
      {index > 0 && " "}
      {words}
    </span>
  ));
}
