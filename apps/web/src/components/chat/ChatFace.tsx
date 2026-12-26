import { Users } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { RowMark } from "@tutly/ui/row";

import type { Chat } from "./chats";

/** A course, a person, or two of the people of a group. */
export function ChatFace({ chat, size = 44 }: { chat: Chat; size?: number }) {
  const { kind, course, faces } = chat;
  if (kind === "COURSE" && course) {
    return <SubjectLogo course={course.title} size={size} />;
  }
  const [first, second] = faces;
  if (!first) {
    return (
      <RowMark style={{ width: size, height: size }}>
        <Users aria-hidden />
      </RowMark>
    );
  }
  if (kind === "DIRECT" || !second) {
    return <PersonAvatar accountId={first.id} src={first.image} size={size} />;
  }
  const small = Math.round(size * 0.68);
  return (
    <span
      className="relative shrink-0"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <PersonAvatar
        accountId={first.id}
        src={first.image}
        size={small}
        className="absolute top-0 left-0"
      />
      <PersonAvatar
        accountId={second.id}
        src={second.image}
        size={small}
        className="ring-background absolute right-0 bottom-0 ring-2"
      />
    </span>
  );
}
