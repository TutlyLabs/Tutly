import { useState } from "react";
import { Check, Copy, Send } from "lucide-react";

import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

/** The longest message a chat takes. */
const MAX_LENGTH = 4000;

/** A text that is ready, to change before it goes out. */
export function WriteDialog({
  title,
  note,
  text: first,
  sendLabel,
  onSend,
  onClose,
}: {
  title: string;
  /** Who gets it, and how. */
  note: string;
  text: string;
  sendLabel: string;
  /** Left out when the text can only be copied. */
  onSend?: (text: string, idempotencyKey: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [text, setText] = useState(first);
  const [state, setState] = useState<"open" | "sending" | "sent">("open");
  const keys = useIdempotencyKey();
  const isEmpty = text.trim() === "";

  const send = async () => {
    if (!onSend) return;
    setState("sending");
    try {
      await onSend(text.trim(), keys.keyFor(text.trim()));
      keys.done();
      setState("sent");
    } catch (error) {
      setState("open");
      toast.failed("send the message", error, send);
    }
  };
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => toast.copied(),
      () => toast.failed("copy the message"),
    );

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{note}</DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Message"
          className="max-h-[50dvh] min-h-52 resize-none px-4 py-3.5"
          maxLength={MAX_LENGTH}
          value={text}
          readOnly={state !== "open"}
          onChange={(event) => setText(event.target.value)}
        />
        <p role="status" className="sr-only">
          {state === "sent" && "Sent"}
        </p>
        <DialogFooter className="sm:justify-start">
          {onSend && (
            <Button
              disabled={isEmpty || state !== "open"}
              onClick={() => void send()}
            >
              {state === "sent" ? <Check /> : <Send />}
              {state === "sent" ? "Sent" : sendLabel}
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={isEmpty}
            onClick={() => void copy()}
          >
            <Copy />
            Copy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
