import { useMemo } from "react";

import { createIdempotencyKeys } from "@/lib/idempotency-key";

/** One key per intended write: stable across double clicks and retries. */
export const useIdempotencyKey = () =>
  useMemo(() => createIdempotencyKeys(), []);
