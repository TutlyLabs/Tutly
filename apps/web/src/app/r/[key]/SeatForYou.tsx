"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { Table } from "@/components/rooms/Table";
import { keepInvite } from "@/lib/planner/invite";
import { roomInviteHref } from "@/lib/rooms/hrefs";
import { Button } from "@tutly/ui/button";

/** Whoever is signed in goes on in the app, where the room is named. */
export function SeatForYou({ linkKey }: { linkKey: string }) {
  const router = useRouter();
  const { user, isPending } = useAuthSession();
  const isIn = Boolean(user);
  useEffect(() => {
    if (isIn) router.replace(roomInviteHref(linkKey));
  }, [isIn, linkKey, router]);
  if (isPending || isIn) return null;
  return (
    <div className="mx-auto grid max-w-115 justify-items-center pt-3.5 text-center">
      <Table isSmall seats={[{ id: "you", label: "Your seat", state: "PALE" }]}>
        <span className="sr-only">A table with a seat for you</span>
      </Table>
      <h1 className="mt-2.5 text-[1.625rem] leading-[1.2] font-[650] tracking-[-0.035em]">
        A friend keeps a seat for you
      </h1>
      <p className="text-muted-foreground mt-1.5 text-base">
        Study together with one timer. Log in with the account of your college
        to see who is there.
      </p>
      <Button
        className="mt-5.5 h-11.5 px-6"
        onClick={() => {
          keepInvite({ thing: "room", key: linkKey });
          router.push("/sign-in");
        }}
      >
        Log in
      </Button>
    </div>
  );
}
