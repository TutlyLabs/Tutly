"use client";

import { useState } from "react";
import { Copy, Download, Share2 } from "lucide-react";

import { HandleField } from "@/app/(protected)/profile/_components/HandleField";
import type { RouterOutputs } from "@/trpc/react";
import { copyLink } from "@/lib/profile-link";
import { shareUrl } from "@/lib/work-path";
import { Button } from "@tutly/ui/button";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import type { Page } from "../types";
import { ResumeLink, resumeWaitsFor } from "../ResumeLink";
import { EditDialog } from "./EditDialog";

export type Settings = RouterOutputs["profile"]["settings"];

const WHO = {
  ONLY_ME: "Only you see your page right now.",
  COLLEGE: "Only people at your college can open it right now.",
  ANYONE: null,
} as const;

export const linkText = (handle: string) =>
  shareUrl(handle).replace(/^https?:\/\//, "");

export function ShareDialog({
  page,
  settings,
  onChangeAudience,
  onClose,
}: {
  page: Page;
  settings: Settings;
  onChangeAudience: () => void;
  onClose: () => void;
}) {
  const { name } = page;
  const { handle, audience } = settings;
  // The picture is drawn from the page as it is now.
  const [version] = useState(() => Date.now());
  // The phone app cannot see it before the page is open to anyone.
  const [hasPicture, setHasPicture] = useState(true);

  if (!handle)
    return (
      <EditDialog
        title="Choose your link"
        text="Short and easy to say. You can change it later."
        onClose={onClose}
      >
        <HandleField
          prefix={linkText("")}
          current={null}
          onSaved={() => undefined}
        />
      </EditDialog>
    );

  const url = shareUrl(handle);
  const picture = `${url}/share.png?t=${version}`;
  const who = WHO[audience];
  const waits = resumeWaitsFor(page);
  return (
    <EditDialog title="Share your page" onClose={onClose}>
      <div className={cn(!hasPicture && "hidden")}>
        <img
          src={picture}
          onError={() => setHasPicture(false)}
          alt="Your name, your line and your first work"
          width={1200}
          height={630}
          className="rounded-item bg-track aspect-1200/630 w-full shadow-[0_0_0_1px_var(--line)]"
        />
        <p className="text-muted-foreground text-small mt-2">
          This picture shows in a chat or a post.
        </p>
      </div>
      <div
        data-slot="panel"
        className="bg-panel rounded-item flex h-12.5 items-center gap-2 pr-1.5 pl-3.5"
      >
        <span className="min-w-0 flex-1 truncate">{linkText(handle)}</span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            void copyLink(url).then(
              (how) => how === "copied" && toast.copied("link"),
              (error: unknown) => toast.failed("copy the link", error),
            )
          }
        >
          <Copy />
          Copy
        </Button>
      </div>
      {who && (
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-pretty">{who}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onChangeAudience}
          >
            Change
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2 max-sm:*:flex-1">
        {typeof navigator !== "undefined" && "share" in navigator && (
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              // Closing the menu is not an error.
              void navigator.share({ title: name, url }).catch(() => undefined)
            }
          >
            <Share2 />
            Send it
          </Button>
        )}
        <Button asChild variant="secondary">
          <a href={picture} download={`${name}.png`}>
            <Download />
            The picture alone
          </a>
        </Button>
        {!waits && <ResumeLink name={name} address={handle} />}
      </div>
      {waits && <p className="text-muted-foreground text-small">{waits}</p>}
    </EditDialog>
  );
}
