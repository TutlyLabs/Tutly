"use client";

import { useRouter } from "next/navigation";
import { toast } from "@tutly/ui/toast";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";

/** Opens the chat with one person. */
export function MessageButton({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  const router = useRouter();
  const open = api.chat.createOrGetDM.useMutation({
    onSuccess: ({ groupId }) => router.push(`/community?g=${groupId}`),
    onError: () => toast.failed("open the chat"),
  });
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={open.isPending}
      aria-label={`Message ${name}`}
      onClick={() => open.mutate({ targetUserId: userId })}
    >
      Message
    </Button>
  );
}
