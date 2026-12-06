"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import Link from "next/link";

import { Button } from "@tutly/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="bg-background flex min-h-dvh flex-col items-center justify-center px-6 py-12 text-center">
      <div
        aria-hidden
        className="bg-destructive/12 text-destructive mb-4 grid size-11 place-items-center rounded-xl"
      >
        <AlertTriangle className="size-5" />
      </div>
      <h1 className="text-foreground text-xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="text-muted-foreground mt-1 max-w-sm text-sm text-pretty">
        We hit an unexpected error. Try again or return home.
      </p>
      {error.digest && (
        <p className="text-muted-foreground mt-2 font-mono text-xs">
          Error ID: {error.digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button type="button" onClick={reset}>
          <RefreshCw />
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Go home</Link>
        </Button>
      </div>
    </div>
  );
}
