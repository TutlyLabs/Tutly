"use client";

import { useRouter } from "next/navigation";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { toast } from "@tutly/ui/toast";

/** For staff of the college and the mentor. It can be undone at once. */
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
  const change = api.portfolio.setTakenDown.useMutation({
    onSuccess: (_, input) => {
      if (input.isTakenDown)
        toast.done("Taken down", {
          undo: () => change.mutate({ ...input, isTakenDown: false }),
        });
      else toast.done("Shown again");
      router.refresh();
    },
    onError: (error) => toast.failed("change this", error),
  });
  return (
    <Button
      variant="secondary"
      disabled={change.isPending}
      onClick={() => change.mutate({ address, id, isTakenDown: !isTakenDown })}
    >
      {isTakenDown ? "Show again" : "Take down"}
    </Button>
  );
}
