import type { RouterOutputs } from "@/trpc/react";
import { firstName } from "@/lib/first-name";
import { capital, dayName, timeOfDay } from "@/lib/when";
import { dayKeyOf } from "@tutly/utils/engagement";
import { classTitle } from "@tutly/utils/titles";

import { plainText } from "./text";

export type ChatList = RouterOutputs["chat"]["list"];
export type Chat = ChatList["chats"][number];
export type ChatPerson = ChatList["mentors"][number];
export type Message = RouterOutputs["chat"]["getMessages"]["messages"][number];

export const ROLE_NAMES: Partial<Record<string, string>> = {
  INSTRUCTOR: "Instructor",
  MENTOR: "Mentor",
  ADMIN: "College",
};

export function chatName({
  kind,
  name,
  person,
}: Pick<Chat, "kind" | "name" | "person">) {
  if (kind === "DIRECT") return person?.name ?? "Somebody";
  // Stored as "Course · Name's mentees", which no list has room for.
  if (kind === "MENTOR" && person) return `${firstName(person.name)}’s group`;
  return name;
}

export const peopleWords = (count: number) =>
  `${count.toLocaleString("en-IN")} ${count === 1 ? "person" : "people"}`;

const BEGINNING = /^Mentor cohort created with (.+)\.$/;

/** Events are stored with a picture sign in front. */
export function eventWords(content: string) {
  const text = content.replace(/^[^\p{L}\p{N}]+/u, "");
  const mentor = BEGINNING.exec(text)?.[1];
  if (mentor) return `${firstName(mentor)}’s group began`;
  const added = /^New class added: (.+)$/.exec(text)?.[1];
  return added ? `New class: ${classTitle(added)}` : text;
}

export function lastWords({ kind, last }: Chat, myId: string) {
  if (!last) return "No messages yet";
  const { type, text, by } = last;
  if (type === "ACTIVITY") return eventWords(text);
  const what =
    type === "IMAGE" ? "Photo" : type === "FILE" ? "File" : plainText(text);
  if (by.id === myId) return `You: ${what}`;
  return kind === "DIRECT" ? what : `${firstName(by.name)}: ${what}`;
}

/** "4:12 pm" today, then "Yesterday", "Friday" and "8 December". */
export function chatTime(at: Date, now = new Date()) {
  const day = dayName(at, now);
  return day === "today" ? timeOfDay(at) : capital(day);
}

/** Written shortly after each other, so they stand under one name. */
const TOGETHER = 5 * 60_000;

export type Entry =
  | { kind: "day"; key: string; at: Date }
  | { kind: "new"; key: string }
  | { kind: "event"; key: string; message: Message }
  | {
      kind: "said";
      key: string;
      by: Message["sender"];
      isMine: boolean;
      messages: Message[];
    };

/** Puts days, the line above what is new, and names between the messages. */
export function arrange(
  messages: readonly Message[],
  myId: string,
  newFrom: string | null,
): Entry[] {
  const entries: Entry[] = [];
  let day = "";
  for (const message of messages) {
    const { id, createdAt, sender } = message;
    const itsDay = dayKeyOf(createdAt);
    if (itsDay !== day) {
      day = itsDay;
      entries.push({ kind: "day", key: day, at: createdAt });
    }
    if (id === newFrom) entries.push({ kind: "new", key: "new" });
    if (message.type === "ACTIVITY") {
      entries.push({ kind: "event", key: id, message });
      continue;
    }
    const before = entries[entries.length - 1];
    const last =
      before?.kind === "said" && before.messages[before.messages.length - 1];
    if (
      last &&
      last.sender.id === sender.id &&
      createdAt.getTime() - last.createdAt.getTime() < TOGETHER
    ) {
      before.messages.push(message);
      continue;
    }
    entries.push({
      kind: "said",
      key: id,
      by: sender,
      isMine: sender.id === myId,
      messages: [message],
    });
  }
  return entries;
}

export interface Reaction {
  emoji: string;
  count: number;
  isMine: boolean;
  names: string;
}

export function countReactions(
  reactions: Message["reactions"],
  myId: string,
): Reaction[] {
  const found = new Map<string, Reaction>();
  for (const { emoji, user } of reactions) {
    const known = found.get(emoji);
    const isMine = user.id === myId;
    found.set(emoji, {
      emoji,
      count: (known?.count ?? 0) + 1,
      isMine: isMine || (known?.isMine ?? false),
      names: known ? `${known.names}, ${user.name}` : user.name,
    });
  }
  return [...found.values()];
}

/** How it looks once the server knows: one more of mine, or one less. */
export function toggleMine(reactions: Reaction[], emoji: string): Reaction[] {
  const known = reactions.find((reaction) => reaction.emoji === emoji);
  if (!known) {
    return [...reactions, { emoji, count: 1, isMine: true, names: "You" }];
  }
  const count = known.count + (known.isMine ? -1 : 1);
  return count === 0
    ? reactions.filter((reaction) => reaction !== known)
    : reactions.map((reaction) =>
        reaction === known
          ? { ...known, count, isMine: !known.isMine }
          : reaction,
      );
}
