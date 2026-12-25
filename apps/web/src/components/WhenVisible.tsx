"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Renders its children from the moment they first scroll into view. */
export function WhenVisible({
  placeholder,
  children,
}: {
  placeholder: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [wasVisible, setWasVisible] = useState(false);

  useEffect(() => {
    if (wasVisible || !ref.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setWasVisible(true);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [wasVisible]);

  return wasVisible ? children : <div ref={ref}>{placeholder}</div>;
}
