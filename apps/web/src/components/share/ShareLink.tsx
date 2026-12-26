"use client";

import { useState } from "react";
import { Copy, Send, Share2 } from "lucide-react";

import { getPreviewUrl } from "@/lib/constants";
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

const addressOf = (path: string) =>
  `${(getPreviewUrl() || window.location.origin).replace(/\/$/, "")}${path}`;

/** The button, and the dialog with the link. */
export function ShareLink({
  title,
  message,
  heading,
  children,
  label = "Share",
  isDisabled,
  path,
  isEnding,
  onOpen,
  onEnd,
}: {
  /** The name of what is shared, and what a friend reads with it. */
  title: string;
  message: string;
  heading: string;
  /** What the others get, and what they never see. */
  children: React.ReactNode;
  label?: string;
  isDisabled?: boolean;
  /** `undefined` while the link is made. */
  path: string | undefined;
  isEnding: boolean;
  onOpen: () => void;
  /** Resolves once the link is over. */
  onEnd: () => Promise<unknown>;
}) {
  const [isOpen, setOpen] = useState(false);
  const address = path && addressOf(path);

  async function end() {
    try {
      await onEnd();
      setOpen(false);
      toast.done("The link no longer works");
    } catch {
      toast.failed("end the link");
    }
  }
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
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title, text: message, url: address });
    } catch {
      // Closed without sending.
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        className="max-md:h-11.5 max-md:flex-1 max-[22.5rem]:[&_svg]:hidden"
        disabled={isDisabled && !isOpen}
        onClick={() => {
          setOpen(true);
          onOpen();
        }}
      >
        <Share2 />
        {label}
      </Button>
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent className="grid-cols-[minmax(0,1fr)]">
          <DialogHeader>
            <DialogTitle>{heading}</DialogTitle>
            <DialogDescription className="text-base">
              {children}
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
            {address && (
              <button
                type="button"
                disabled={isEnding}
                onClick={() => void end()}
                className="text-muted-foreground hover:text-foreground text-small mr-auto cursor-pointer font-medium max-sm:order-last max-sm:basis-full! max-sm:py-2"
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
