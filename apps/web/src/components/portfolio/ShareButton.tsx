"use client";

import { Share2 } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { toast } from "@tutly/ui/toast";

/** Opens the share menu of the phone, or copies the link where there is none. */
export function ShareButton({
  name,
  address,
}: {
  name: string;
  address: string;
}) {
  const share = async () => {
    const url = `${window.location.origin}/u/${address}`;
    if (navigator.share) {
      // Closing the menu is not an error.
      await navigator.share({ title: name, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.copied("link");
  };
  return (
    <Button variant="secondary" onClick={() => void share()}>
      <Share2 />
      Share
    </Button>
  );
}
