"use client";

import { useState } from "react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { toast } from "@tutly/ui/toast";

const MOST = 500;
const SHORTEST_REASON = 5;

export function TakePoints({
  courseId,
  student,
  onClose,
}: {
  courseId: string;
  student: { username: string; name: string };
  onClose: () => void;
}) {
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const utils = api.useUtils();
  const { mutate, isPending } = api.engagement.adjustPoints.useMutation({
    onSuccess: () => {
      toast.done(`Points taken from ${student.name}`);
      void utils.league.invalidate();
      onClose();
    },
  });
  const amount = Number(points);
  const isValid =
    Number.isInteger(amount) &&
    amount >= 1 &&
    amount <= MOST &&
    reason.trim().length >= SHORTEST_REASON;
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Take points away</DialogTitle>
          <DialogDescription>
            {student.name} sees the reason. Marks stay as they are.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            mutate({
              courseId,
              username: student.username,
              points: -amount,
              reason: reason.trim(),
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="points">Points</Label>
            <Input
              id="points"
              type="number"
              inputMode="numeric"
              min={1}
              max={MOST}
              className="w-28"
              value={points}
              onChange={(event) => setPoints(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reason">Reason</Label>
            <Input
              id="reason"
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!isValid || isPending}>
              Take away
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
