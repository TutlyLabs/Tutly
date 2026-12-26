import { EmptyState } from "@tutly/ui/empty-state";

export const LinkIsOver = () => (
  <EmptyState
    className="mx-auto max-w-3xl"
    thing="memo"
    title="This link no longer works"
  >
    Ask the person who sent it for a new one.
  </EmptyState>
);
