"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

interface Heading {
  title: string;
  back?: string;
}

const Current = createContext<Heading | null>(null);
const Change = createContext<(heading: Heading | null) => void>(
  () => undefined,
);

export function HeadingProvider({ children }: { children: React.ReactNode }) {
  const [heading, setHeading] = useState<Heading | null>(null);
  return (
    <Change.Provider value={setHeading}>
      <Current.Provider value={heading}>{children}</Current.Provider>
    </Change.Provider>
  );
}

export const useHeadingOverride = () => useContext(Current);

/** Lets a page name itself in the top bar, and say where "back" leads. */
export function useHeading(title: string | undefined, back?: string) {
  const change = useContext(Change);
  const heading = useMemo(
    () => (title ? { title, back } : null),
    [title, back],
  );
  useEffect(() => {
    change(heading);
    return () => change(null);
  }, [change, heading]);
}
