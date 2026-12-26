"use client";

import { useRouter } from "next/navigation";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { SharedList } from "@/components/track/SharedList";
import { sharedHref } from "@/lib/planner/hrefs";
import { keepInvite } from "@/lib/planner/invite";
import type { SharedTracker as List } from "@/lib/planner/types";

/** Read without an account. The button leads into the app, and back to it. */
export function SharedTracker({
  linkKey,
  list,
}: {
  linkKey: string;
  list: List;
}) {
  const router = useRouter();
  const { user } = useAuthSession();
  return (
    <SharedList
      list={list}
      note={
        user
          ? "It opens in your Tutly."
          : "Free. You need an account, that takes a minute."
      }
      onUse={() => {
        if (user) return router.push(sharedHref(linkKey));
        keepInvite({ thing: "tracker", key: linkKey });
        router.push("/sign-in");
      }}
    />
  );
}
