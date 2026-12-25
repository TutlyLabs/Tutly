import dynamic from "next/dynamic";
import type { ComponentType, ReactNode } from "react";

import { loadWithRetry } from "./load-with-retry";

/** A component that is downloaded the first time it is shown. */
export const lazy = <Props extends object>(
  load: () => Promise<ComponentType<Props> | { default: ComponentType<Props> }>,
  placeholder: ReactNode,
) =>
  dynamic<Props>(() => loadWithRetry(load), {
    ssr: false,
    loading: () => placeholder,
  });
