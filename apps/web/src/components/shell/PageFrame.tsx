"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "@tutly/utils";

import { useLayout } from "@/providers/layout-provider";

const ENTER: Keyframe[] = [
  { opacity: 0, transform: "translateY(4px)" },
  { opacity: 1, transform: "none" },
];

/** The sheet a page sits on. Owns scrolling, the skip target and the entrance. */
export function PageFrame({ children }: { children: ReactNode }) {
  const { className } = useLayout();
  const main = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const last = useRef<string | null>(null);

  useEffect(() => {
    const key = `${pathname}?${search}`;
    if (last.current !== null && last.current !== key)
      main.current?.scrollTo({ top: 0, behavior: "instant" });
    last.current = key;
  }, [pathname, search]);

  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = content.current?.animate(ENTER, {
      duration: 180,
      easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
    });
    return () => animation?.cancel();
  }, [pathname]);

  return (
    <main
      id="main-content"
      ref={main}
      tabIndex={-1}
      className="bg-background @container/main min-h-0 min-w-0 flex-1 overflow-auto outline-none md:rounded-3xl"
    >
      <div
        ref={content}
        className={cn(
          "h-full px-4 pt-6 pb-10 [--page-h:calc(100dvh-11rem)] md:px-8 md:pt-8 md:pb-12 md:[--page-h:calc(100dvh-6rem)]",
          className,
        )}
      >
        {children}
      </div>
    </main>
  );
}
