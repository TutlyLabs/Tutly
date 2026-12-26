"use client";

import { useState } from "react";
import { Copy, Send, Share2 } from "lucide-react";

import { getPreviewUrl } from "@/lib/constants";
import { sharedPath } from "@/lib/planner/hrefs";
import { usePlan } from "@/lib/planner/PlannerProvider";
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
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";

const addressOf = (key: string) =>
  `${(getPreviewUrl() || window.location.origin).replace(/\/$/, "")}${sharedPath(key)}`;

/** The button, and the dialog with the link. */
export function ShareTracker({
  id,
  title,
  label = "Share",
}: {
  id: string;
  title: string;
  label?: string;
}) {
  const [isOpen, setOpen] = useState(false);
  const { unsent } = usePlan();
  const share = api.planner.share.useMutation({
    onError: () => {
      setOpen(false);
      toast.failed("make the link");
    },
  });
  const stop = api.planner.stopSharing.useMutation({
    onSuccess: () => {
      setOpen(false);
      share.reset();
      toast.done("The link no longer works");
    },
    onError: () => toast.failed("end the link"),
  });
  const address = share.data && addressOf(share.data.key);

  async function copy() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      toast.copied("link");
    } catch {
      toast.failed("copy the link");
    }
  }
  async function send() {
    if (!address) return;
    const text = `${title}, the list I use`;
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title, text, url: address });
    } catch {
      // Closed without sending.
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        className="max-md:h-11.5 max-md:flex-1"
        // What was made a moment ago has to reach the server first.
        disabled={unsent > 0 && !isOpen}
        onClick={() => {
          setOpen(true);
          if (!share.data) share.mutate({ id });
        }}
      >
        <Share2 />
        {label}
      </Button>
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share this tracker</DialogTitle>
            <DialogDescription className="text-base">
              Your friends get the same list, at zero. They see your first name,
              and never how far you are.
            </DialogDescription>
          </DialogHeader>
          {address ? (
            <div className="flex h-12 items-center gap-2 rounded-(--field-radius) bg-(--field-bg) pr-1.75 pl-3.5">
              <span className="min-w-0 flex-1 truncate">
                {address.replace(/^https?:\/\//, "")}
              </span>
              <Button size="sm" variant="secondary" onClick={() => void copy()}>
                <Copy />
                Copy
              </Button>
            </div>
          ) : (
            <Skeleton className="h-12 rounded-(--field-radius)" />
          )}
          <DialogFooter className="items-center">
            {share.data && (
              <button
                type="button"
                disabled={stop.isPending}
                onClick={() => stop.mutate({ id })}
                className="text-muted-foreground hover:text-foreground text-small mr-auto cursor-pointer font-medium max-sm:order-last max-sm:w-full max-sm:flex-none max-sm:py-2"
              >
                End the link
              </button>
            )}
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button disabled={!address} onClick={() => void send()}>
              <Send />
              Send to a friend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
