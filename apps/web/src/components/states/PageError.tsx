import Link from "next/link";

import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { SaidHere } from "@tutly/ui/said-here";

/**
 * Wrong address, deleted, or not for this person. One page for all three: the
 * server does not say which, so that nobody can try out addresses.
 */
export function NothingHere({ home = "/dashboard" }: { home?: string }) {
  return (
    <EmptyPage
      thing="books"
      title="There is nothing here"
      action={
        <Button asChild>
          <Link href={home}>Go home</Link>
        </Button>
      }
    >
      It was moved or deleted, or it belongs to a course you are not in.
    </EmptyPage>
  );
}

const REFUSED = ["NOT_FOUND", "FORBIDDEN", "BAD_REQUEST"];

/** For a whole page that did not load. Trying again only helps with a fault. */
export function PageError({
  error,
  onRetry,
}: {
  error: { data?: { code?: string } | null } | null;
  onRetry: () => void;
}) {
  return (
    <div className="mx-auto max-w-[73.5rem]">
      {REFUSED.includes(error?.data?.code ?? "") ? (
        <>
          <SaidHere />
          <NothingHere />
        </>
      ) : (
        <LoadError onRetry={onRetry} />
      )}
    </div>
  );
}
