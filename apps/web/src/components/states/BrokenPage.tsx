"use client";

import { useEffect } from "react";

import { isLoadError } from "@/lib/load-with-retry";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { useOffline } from "@tutly/ui/use-offline";

import { Brand } from "@/components/shell/Brand";

const RELOADED_AT = "tutly-reloaded-at";

/** After a release, an open page asks for files that are gone. */
function reloadOnce() {
  const last = Number(sessionStorage.getItem(RELOADED_AT));
  if (!navigator.onLine || Date.now() - last < 60_000) return;
  sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  window.location.reload();
}

export interface PageCrash {
  error: Error & { digest?: string };
  reset: () => void;
}

/** What to do about a page that crashed. */
export function useCrash({ error, reset }: PageCrash) {
  useEffect(() => {
    console.error(error);
    if (isLoadError(error)) reloadOnce();
  }, [error]);
  return () => (isLoadError(error) ? window.location.reload() : reset());
}

export function BrokenPage({
  error,
  onRetry,
}: {
  error: PageCrash["error"];
  onRetry: () => void;
}) {
  const isLoading = isLoadError(error);
  const isOffline = useOffline(isLoading ? onRetry : undefined);
  if (isOffline && isLoading) {
    return (
      <EmptyPage thing="hourglass" title="You are offline">
        This page loads when you are back.
      </EmptyPage>
    );
  }
  return (
    <EmptyPage
      thing="hourglass"
      title="This page has stopped"
      action={
        <div className="flex gap-2">
          <Button onClick={onRetry}>Try again</Button>
          <Button
            variant="secondary"
            // Loads everything anew, unlike a link inside the app.
            onClick={() => window.location.assign("/")}
          >
            Go home
          </Button>
        </div>
      }
    >
      What you saved is still there.
      {error.digest && (
        <span className="text-small block pt-1">
          If it happens again, tell us this number: {error.digest}
        </span>
      )}
    </EmptyPage>
  );
}

/** Around a page that stands alone, without the menu. */
export const AlonePage = ({ children }: { children: React.ReactNode }) => (
  <main className="bg-background grid min-h-dvh place-items-center p-4">
    <div className="grid w-full max-w-2xl gap-5">
      <Brand href="/" className="justify-self-center" />
      {children}
    </div>
  </main>
);
