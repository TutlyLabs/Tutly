import { FileLink } from "@/components/chat/Bubble";
import { MessageText } from "@/components/chat/MessageText";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

export interface SaidMessage {
  type: string;
  content: string;
  metadata: unknown;
  sender: { id: string; name: string; image: string | null };
}

const nameOfFile = ({ type, metadata }: SaidMessage) => {
  const { fileName } = (metadata ?? {}) as { fileName?: unknown };
  if (typeof fileName === "string") return fileName;
  return type === "IMAGE" ? "Photo" : "File";
};

/** A message outside of its chat: who and what. */
export function Said({
  message,
  isMeant = false,
  isRaised = false,
}: {
  message: SaidMessage;
  /** The one that was reported, not one beside it. */
  isMeant?: boolean;
  isRaised?: boolean;
}) {
  const { sender, type, content } = message;
  return (
    <li
      className={cn(
        "flex gap-3 rounded-[0.8125rem] px-3 py-2.25 leading-[1.4]",
        !isMeant && "text-muted-foreground",
        isRaised && "bg-background dark:bg-raised",
      )}
    >
      <PersonAvatar accountId={sender.id} src={sender.image} size={30} />
      <div className="min-w-0 flex-1">
        <b className="block text-sm font-semibold">{sender.name}</b>
        {content === "" ? (
          "Gone for good"
        ) : type === "TEXT" ? (
          <MessageText content={content} />
        ) : (
          <FileLink href={content} name={nameOfFile(message)} />
        )}
      </div>
    </li>
  );
}
