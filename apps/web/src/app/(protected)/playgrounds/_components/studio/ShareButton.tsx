"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";

import type { DraftPlace } from "@/lib/drafts/place";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { toast } from "@tutly/ui/toast";

import { useDraft } from "../drafts/DraftProvider";

type Practice = Extract<DraftPlace, { template: string }>;

const linkTo = (shareId: string) =>
  `${window.location.origin}/playgrounds/shared?id=${shareId}`;

/** Only for practice: a link to an assignment would be one to its solution. */
export function ShareButton({ title }: { title: string }) {
  const draft = useDraft();
  if (!draft || !("template" in draft.place)) return null;
  return <Share place={draft.place} title={title} />;
}

function Share({ place, title }: { place: Practice; title: string }) {
  const { keeper, shareId: before } = useDraft()!;
  const [shareId, setShareId] = useState(before);
  const [isSaving, setSaving] = useState(false);
  const utils = api.useUtils();
  const refresh = () => void utils.drafts.list.invalidate();
  const start = api.drafts.share.useMutation({
    onSuccess: (made) => {
      setShareId(made.shareId);
      refresh();
    },
    onError: (error) => toast.failed("make a link", error),
  });
  const stop = api.drafts.unshare.useMutation({
    onSuccess: () => {
      setShareId(null);
      refresh();
    },
    onError: (error) => toast.failed("stop sharing", error),
  });

  const make = async () => {
    // Others see what is saved, so the latest letters go first.
    setSaving(true);
    await keeper.settle();
    setSaving(false);
    start.mutate({ place });
  };
  const send = async (url: string) => {
    // On a phone the messengers are one tap away.
    if ("share" in navigator && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url).then(
      () => toast.copied("Link"),
      (error: unknown) => toast.failed("copy the link", error),
    );
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          className="max-md:text-muted-foreground max-md:size-10 max-md:bg-transparent max-md:!px-0"
        >
          <Share2 />
          <span className="max-md:sr-only">Share</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share {title}</DialogTitle>
          <DialogDescription>
            Everyone at your college who has the link can run it and make a
            copy. They see it as you saved it last.
          </DialogDescription>
        </DialogHeader>
        {shareId ? (
          <>
            <Input
              readOnly
              value={linkTo(shareId)}
              aria-label="Link"
              onFocus={(event) => event.target.select()}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                disabled={stop.isPending}
                onClick={() => stop.mutate({ place })}
                className="text-muted-foreground -ml-3"
              >
                Stop sharing
              </Button>
              <Button onClick={() => void send(linkTo(shareId))}>
                Copy link
              </Button>
            </div>
          </>
        ) : (
          <Button
            disabled={isSaving || start.isPending}
            onClick={() => void make()}
            className="justify-self-end"
          >
            Make a link
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
