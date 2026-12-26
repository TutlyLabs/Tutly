"use client";

import {
  BrokenPage,
  type PageCrash,
  useCrash,
} from "@/components/states/BrokenPage";
import { useLook } from "@/lib/use-look";

/** In the new look the menu stays, so that every other page can be reached. */
export default function ProtectedError(crash: PageCrash) {
  const look = useLook();
  // Today's page is the one for the whole app.
  if (look !== "new") throw crash.error;
  return <Crash {...crash} />;
}

function Crash(crash: PageCrash) {
  return <BrokenPage error={crash.error} onRetry={useCrash(crash)} />;
}
