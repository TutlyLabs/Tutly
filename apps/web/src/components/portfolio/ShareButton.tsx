"use client";

import { Share2 } from "lucide-react";

import { copyLink } from "@/lib/profile-link";
import { shareUrl } from "@/lib/work-path";
import { Button } from "@tutly/ui/button";
import { toast } from "@tutly/ui/toast";

/** Opens the share menu of the phone, or copies the link where there is none. */
export function ShareButton({
  name,
  address,
  id,
}: {
  name: string;
  address: string;
  /** Of one piece of work; without it the whole page is shared. */
  id?: string;
}) {
  const share = async () => {
    const url = shareUrl(address, id);
    if (navigator.share) {
      // Closing the menu is not an error.
      await navigator.share({ title: name, url }).catch(() => undefined);
      return;
    }
    if ((await copyLink(url)) === "copied") toast.copied("link");
  };
  return (
    <Button variant="secondary" onClick={() => void share()}>
      <Share2 />
      Share
    </Button>
  );
}
