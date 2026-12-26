"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { Label } from "@tutly/ui/label";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

const MAX_REASON = 300;

/** For staff of the college. The student keeps the work and reads the reason. */
export function TakeDown({
  address,
  id,
  isTakenDown,
}: {
  address: string;
  id: string;
  isTakenDown: boolean;
}) {
  const router = useRouter();
  const field = useId();
  const [isOpen, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const change = api.portfolio.setTakenDown.useMutation({
    onSuccess: (_, input) => {
      toast.done(input.reason ? "Taken down" : "Shown again");
      setOpen(false);
      setReason("");
      router.refresh();
    },
    onError: (error) => toast.failed("change this", error),
  });

  if (isTakenDown)
    return (
      <Button
        variant="secondary"
        disabled={change.isPending}
        onClick={() => change.mutate({ address, id, reason: null })}
      >
        Show again
      </Button>
    );
  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">Take down</Button>
      </DialogTrigger>
      <DialogContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            change.mutate({ address, id, reason });
          }}
        >
          <DialogHeader>
            <DialogTitle>Take this work down?</DialogTitle>
            <DialogDescription>
              Nobody but staff and the student sees it then. You can show it
              again at any time.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor={field} className="mt-4 mb-2">
            Why? The student reads this.
          </Label>
          <Textarea
            id={field}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={MAX_REASON}
            rows={3}
            required
            minLength={3}
          />
          <DialogFooter className="mt-5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={change.isPending || reason.trim().length < 3}
            >
              Take down
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
