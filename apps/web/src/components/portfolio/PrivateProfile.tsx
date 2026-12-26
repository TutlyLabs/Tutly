import Link from "next/link";
import { Lock } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { RowMark } from "@tutly/ui/row";

/** The same for unknown, closed and disabled, so it does not tell which. */
export function PrivateProfile() {
  return (
    <div className="mx-auto mt-18 max-w-115">
      <RowMark className="mb-4 size-12">
        <Lock />
      </RowMark>
      <h1 className="text-title">This profile is private</h1>
      <p className="text-muted-foreground mt-1.5">
        If you are at the same college, log in to see it.
      </p>
      <Button asChild className="mt-5">
        <Link href="/sign-in">Log in</Link>
      </Button>
    </div>
  );
}
