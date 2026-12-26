"use client";

import { Check, Copy } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { useLook } from "@/lib/use-look";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

const COPIED_MS = 1600;

/** Marks it, for somebody who then copies it by hand. */
function select(code: HTMLElement) {
  // Where a finger holds something, words cannot be marked otherwise.
  code.style.setProperty("user-select", "text");
  code.style.setProperty("-webkit-user-select", "text");
  window.getSelection()?.selectAllChildren(code);
}

/** Copies the code beside it, without the numbers of the lines. */
export function CopyCode({
  isDark = false,
}: {
  /** On an area that is dark in both themes. */
  isDark?: boolean;
}) {
  const [isCopied, setCopied] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    const block = button.current?.closest<HTMLElement>("[data-slot=code]");
    const code =
      block?.querySelector<HTMLElement>("code") ?? block?.querySelector("pre");
    if (!code) return;
    try {
      await navigator.clipboard.writeText(
        (code.textContent ?? "").replace(/\n$/, ""),
      );
    } catch {
      select(code);
      toast.check("Copying is not allowed here", {
        detail: "The code is selected, so you can copy it yourself.",
      });
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  const Icon = isCopied ? Check : Copy;
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="Copy the code"
        onClick={() => void copy()}
        // Holding the message around it opens a menu.
        onPointerDown={(event) => event.stopPropagation()}
        className={cn(
          "absolute top-1.5 right-1.5 z-1 grid size-8 cursor-pointer place-items-center rounded-lg transition-opacity duration-150",
          "focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/code:opacity-100",
          isDark
            ? "bg-[#2c2c2c] text-[#e6e6e6] hover:text-white"
            : "bg-track text-muted-foreground hover:text-foreground",
          isCopied && "opacity-100!",
        )}
      >
        <Icon aria-hidden className="size-4" />
      </button>
      <span role="status" className="sr-only">
        {isCopied ? "Copied" : ""}
      </span>
    </>
  );
}

/** Code with the sign to copy it. Without the sign in today's look. */
export function CodeBlock({
  children,
  className,
  isDark,
}: {
  children: ReactNode;
  className?: string;
  isDark?: boolean;
}) {
  if (useLook() !== "new") return children;
  return (
    <div data-slot="code" className={cn("group/code relative", className)}>
      {children}
      <CopyCode isDark={isDark} />
    </div>
  );
}
