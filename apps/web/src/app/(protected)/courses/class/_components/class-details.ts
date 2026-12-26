import type { RouterOutputs } from "@/trpc/react";

export type ClassDetails = RouterOutputs["classes"]["getClassDetails"];
export type Attachment = ClassDetails["attachments"][number];
