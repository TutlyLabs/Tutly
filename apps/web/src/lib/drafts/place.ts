import type { RouterInputs, RouterOutputs } from "@/trpc/react";

/** Where a draft belongs: an assignment, or practice with one template. */
export type DraftPlace = RouterInputs["drafts"]["get"]["place"];
export type LoadedDraft = RouterOutputs["drafts"]["get"];

/** Its name in this browser. */
export function nameOf(place: DraftPlace): string {
  if ("assignmentId" in place) return `assignment:${place.assignmentId}`;
  const { template, name } = place;
  // Not a colon: the drafts without a name would then find the others as well.
  return `free:${template}${name ? `~${name}` : ""}`;
}

/** `undefined` for an address somebody has changed by hand. */
export const draftNameFrom = (value: string | null): string | undefined =>
  value && /^[a-z0-9]{1,24}$/.test(value) ? value : undefined;

export const newDraftName = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (byte) =>
    (byte % 36).toString(36),
  ).join("");
