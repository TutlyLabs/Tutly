"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, Megaphone } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import type { Notice } from "./words";
import { ReplyField } from "./ReplyField";
import { useSeen } from "./use-notices";
import { noticeTime, noticeWords } from "./words";

const FROM_PEOPLE = ["message", "mention", "marked", "recording"];

/** Two lines: what happened, then the time and what it is about. */
export function NoticeRow({
  notice,
  inPanel = false,
  onSeen,
  onOpen,
}: {
  notice: Notice;
  /** The narrow panel under the bell. */
  inPanel?: boolean;
  onSeen: (ids: string[]) => void;
  onOpen?: () => void;
}) {
  const [isReplying, setReplying] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const { unread, ids, at, person, content } = notice;
  const { title, about, href, action } = noticeWords(notice);
  const ref = useSeen(unread && !isReplying ? () => onSeen(ids) : null);
  const chatId = "groupId" in content ? content.groupId : null;
  const name = person?.name ?? "this message";
  const canReply = action === "Reply" && !isReplying && sent === null;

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
  const line = inPanel ? "truncate" : "max-md:line-clamp-2 md:truncate";
  const button = "relative z-10 shrink-0 max-md:h-9.5 max-md:px-4";

  return (
    <li
      ref={ref}
      className={cn(
        "relative flex gap-3",
        isReplying ? "items-start" : "items-center",
        inPanel
          ? "has-[a[data-row]:hover]:bg-soft rounded-[0.875rem] px-2 py-2.25 dark:has-[a[data-row]:hover]:bg-white/6"
          : "py-3.25 md:gap-3.5",
      )}
    >
      <span className="relative shrink-0">
        <Lead notice={notice} />
        {unread && (
          <span
            className={cn(
              "bg-foreground absolute -top-0.5 -right-0.5 size-2 rounded-full ring-[2.5px]",
              inPanel ? "ring-raised" : "ring-background",
            )}
          >
            <span className="sr-only">New</span>
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-[0.9375rem] leading-[1.4]",
            unread ? "font-[650]" : "font-medium",
            line,
          )}
        >
          {href ? (
            <Link
              href={href}
              {...link}
              data-row
              className="after:absolute after:inset-0 after:rounded-[0.875rem]"
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </p>
        <p className={cn("text-muted-foreground text-sm leading-[1.45]", line)}>
          <time dateTime={at.toISOString()}>{noticeTime(at)}</time>
          {(sent ?? about) && (
            <>
              <span className="mx-1.5" aria-hidden>
                ·
              </span>
              {sent === null ? about : `You: ${sent}`}
            </>
          )}
        </p>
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
      </div>
      {action === "Reply"
        ? canReply &&
          chatId && (
            <Button
              variant="secondary"
              size="sm"
              className={button}
              onClick={() => setReplying(true)}
              aria-label={`Reply to ${name}`}
            >
              Reply
            </Button>
          )
        : action &&
          href && (
            <Button asChild variant="secondary" size="sm" className={button}>
              {/* The row leads there as well, one stop is enough. */}
              <Link href={href} {...link} tabIndex={-1} aria-hidden>
                {action}
              </Link>
            </Button>
          )}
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
      {content.kind === "notice" ? (
        <Megaphone aria-hidden />
      ) : (
        <Bell aria-hidden />
      )}
    </RowMark>
  );
}
