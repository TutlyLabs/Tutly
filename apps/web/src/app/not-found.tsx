import Link from "next/link";
import { Compass } from "lucide-react";

import { Button } from "@tutly/ui/button";

export default function NotFound() {
  return (
    <div className="bg-background flex min-h-dvh flex-col items-center justify-center px-6 py-12 text-center">
      <div
        aria-hidden
        className="bg-primary/10 text-primary mb-4 grid size-11 place-items-center rounded-xl"
      >
        <Compass className="size-5" />
      </div>
      <h1 className="text-foreground text-xl font-semibold tracking-tight">
        Page not found
      </h1>
      <p className="text-muted-foreground mt-1 max-w-sm text-sm text-pretty">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button asChild>
          <Link href="/">Return home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
