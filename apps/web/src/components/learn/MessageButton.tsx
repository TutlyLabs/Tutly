"use client";

import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";

import { toast } from "@tutly/ui/toast";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";

/** Opens the chat with one person. */
export function MessageButton({
  userId,
  name,
  wide,
}: {
  userId: string;
  name: string;
  /** Over the whole width of a panel. */
  wide?: boolean;
}) {
  const router = useRouter();
  const open = api.chat.createOrGetDM.useMutation({
    onSuccess: ({ groupId }) => router.push(`/community?g=${groupId}`),
    onError: () => toast.failed("open the chat"),
  });
  return (
    <Button
      variant="secondary"
      size={wide ? "default" : "sm"}
      className={wide ? "w-full" : undefined}
      disabled={open.isPending}
      aria-label={`Message ${name}`}
      onClick={() => open.mutate({ targetUserId: userId })}
    >
      {wide && <MessageCircle />}
      Message
    </Button>
  );
}
