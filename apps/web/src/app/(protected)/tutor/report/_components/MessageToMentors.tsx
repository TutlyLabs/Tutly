import { useState } from "react";
import { Check, Copy, ExternalLink, Send } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { firstName } from "@/lib/first-name";
import { createIdempotencyKeys } from "@/lib/idempotency-key";
import { mentorMessage } from "@/lib/mentor-message";
import { whatsappLink } from "@/lib/whatsapp";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

type Mentor = NonNullable<
  RouterOutputs["reports"]["course"]["mentors"]
>[number]["person"];

/** The longest message a chat takes. */
const MAX_LENGTH = 4000;
const NO_MENTORS: { person: Mentor }[] = [];

/** One text for each mentor, written from the numbers of the group. */
export function MessageToMentors({
  course,
  isOnlyCourse,
}: {
  course: { id: string; title: string };
  isOnlyCourse: boolean;
}) {
  const { user } = useAuthSession();
  const { data: report } = api.reports.course.useQuery({ courseId: course.id });
  const [chosen, setChosen] = useState<string>();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  /** The text that went out, so that a changed one can follow. */
  const [sent, setSent] = useState<Record<string, string>>({});

  const mentors = (report?.mentors ?? NO_MENTORS)
    .map(({ person }) => person)
    .filter(({ id }) => id !== user?.id);
  const mentor = mentors.find(({ id }) => id === chosen) ?? mentors[0];
  if (report && !mentor) return null;
  const isAlone = (name: string) =>
    mentors.filter((other) => firstName(other.name) === firstName(name))
      .length === 1;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" className="max-md:!basis-full" disabled={!mentor}>
          <Send />
          Message to mentors
        </Button>
      </DialogTrigger>
      {mentor && (
        <DialogContent
          aria-describedby={undefined}
          className="grid-cols-[minmax(0,1fr)] sm:max-w-xl"
        >
          <DialogHeader>
            <DialogTitle>Message to mentors</DialogTitle>
          </DialogHeader>
          <TabRow
            quiet
            // With a mouse nobody finds what a row hides at its end.
            className="md:**:data-[slot=tabs-list]:flex-wrap"
            label="Mentor"
            value={mentor.id}
            onChange={setChosen}
            tabs={mentors.map(({ id, name }) => ({
              name: id,
              label:
                (isAlone(name) ? firstName(name) : name) +
                (id in sent ? ", sent" : ""),
            }))}
          />
          <Letter
            key={mentor.id}
            courseId={course.id}
            courseTitle={isOnlyCourse ? undefined : course.title}
            mentor={mentor}
            draft={drafts[mentor.id]}
            onChange={(text) => setDrafts({ ...drafts, [mentor.id]: text })}
            sent={sent[mentor.id]}
            onSent={(text) =>
              setSent((before) => ({ ...before, [mentor.id]: text }))
            }
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

function Letter({
  courseId,
  courseTitle,
  mentor,
  draft,
  onChange,
  sent,
  onSent,
}: {
  courseId: string;
  courseTitle?: string;
  mentor: Mentor;
  draft: string | undefined;
  onChange: (text: string) => void;
  sent: string | undefined;
  onSent: (text: string) => void;
}) {
  const { data, isError, refetch } = api.reports.mentor.useQuery({
    courseId,
    username: mentor.username,
  });
  const openChat = api.chat.createOrGetDM.useMutation();
  const sendMessage = api.chat.sendMessage.useMutation();
  const [keys] = useState(createIdempotencyKeys);
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <Skeleton className="h-80 rounded-2xl" />
    );
  }

  const text = draft ?? mentorMessage(mentor.name, data, courseTitle);
  const isEmpty = text.trim() === "";
  const isSent = sent === text;
  const isSending = openChat.isPending || sendMessage.isPending;

  const send = async () => {
    try {
      const { groupId } = await openChat.mutateAsync({
        targetUserId: mentor.id,
      });
      const message = { groupId, content: text.trim() };
      await sendMessage.mutateAsync({
        ...message,
        idempotencyKey: keys.keyFor(message),
      });
      keys.done();
      onSent(text);
    } catch (error) {
      toast.failed("send the message", error, send);
    }
  };
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => toast.copied(),
      () => toast.failed("copy the message"),
    );

  return (
    <>
      <Textarea
        aria-label={`Message to ${mentor.name}`}
        className="max-h-[50dvh] min-h-40 resize-none px-4 py-3.5"
        maxLength={MAX_LENGTH}
        value={text}
        readOnly={isSending}
        onChange={(event) => onChange(event.target.value)}
      />
      <DialogFooter className="sm:justify-start">
        <Button
          disabled={isEmpty || isSending || isSent}
          onClick={() => void send()}
        >
          {isSent ? <Check /> : <Send />}
          {isSent ? "Sent" : "Send in Tutly"}
        </Button>
        {/* Inside the button it would take away its name. */}
        <span role="status" className="sr-only">
          {isSent && "Sent"}
        </span>
        <Button asChild variant="secondary">
          <a
            href={whatsappLink(data.mobile, text)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink />
            Open in WhatsApp
          </a>
        </Button>
        <Button
          variant="secondary"
          disabled={isEmpty}
          onClick={() => void copy()}
        >
          <Copy />
          Copy
        </Button>
      </DialogFooter>
    </>
  );
}
