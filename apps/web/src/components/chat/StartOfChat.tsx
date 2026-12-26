import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { classTitle } from "@tutly/utils/titles";

import type { Chat } from "./chats";
import { ChatFace } from "./ChatFace";
import { chatName, peopleWords } from "./chats";

/** Stands above the first message while there are only a few. */
export function StartOfChat({
  chat,
  isStudent,
  onStart,
}: {
  chat: Chat;
  isStudent: boolean;
  onStart: (words: string) => void;
}) {
  const { kind, people, canPost, course } = chat;
  const canAsk = isStudent && canPost && kind !== "DIRECT" && course !== null;
  return (
    <div className="grid justify-items-center px-2 pt-7 pb-3 text-center md:pt-14 md:pb-7">
      <ChatFace chat={chat} size={64} />
      <h2 className="mt-4.5 text-2xl font-[650] tracking-[-0.03em]">
        {kind === "COURSE" ? "This is your course group" : chatName(chat)}
      </h2>
      <p className="text-muted-foreground mt-1 max-w-100 text-balance">
        {kind === "DIRECT"
          ? "Only the two of you read this."
          : canPost
            ? `${peopleWords(people)} read it. Short questions are welcome.`
            : "New classes and assignments show here. Only your teachers write."}
      </p>
      {canAsk && <Starters courseId={course.id} onStart={onStart} />}
    </div>
  );
}

function Starters({
  courseId,
  onStart,
}: {
  courseId: string;
  onStart: (words: string) => void;
}) {
  const { data } = api.studentCourse.outline.useQuery({ courseId });
  const [newest] = data?.classes ?? [];
  const work = data
    ? [...data.classes.flatMap((item) => item.work), ...data.otherWork]
    : [];
  const open = work.find(({ status }) => status.kind === "todo");
  const starters = [
    ...(newest ? [classTitle(newest.title)] : []),
    ...(open ? [open.title] : []),
  ].map((name) => ({ label: `Ask about ${name}`, words: `${name}: ` }));
  return (
    <div className="mt-5 flex flex-wrap justify-center gap-2">
      {[
        ...starters,
        {
          label: "Find someone to study with",
          words: "Who wants to study together?",
        },
      ].map(({ label, words }) => (
        <Button
          key={label}
          variant="secondary"
          size="sm"
          className="max-w-full"
          onClick={() => onStart(words)}
        >
          <span className="truncate">{label}</span>
        </Button>
      ))}
    </div>
  );
}
