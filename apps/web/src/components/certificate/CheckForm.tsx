"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

export function CheckForm({ className }: { className?: string }) {
  const router = useRouter();
  const id = useId();
  const [number, setNumber] = useState("");
  return (
    <form
      className={cn("max-w-115 print:hidden", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const typed = number.trim();
        if (typed) router.push(`/certificate/${encodeURIComponent(typed)}`);
      }}
    >
      <label htmlFor={id} className="text-small mb-2 block font-semibold">
        Check another certificate
      </label>
      <div
        data-slot="panel"
        className="bg-panel rounded-item flex h-12.5 items-center gap-2 pr-1.5 pl-3.5"
      >
        <input
          id={id}
          value={number}
          onChange={(event) => setNumber(event.target.value)}
          placeholder="The number at the bottom, like 7F3K-92QD"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent text-base outline-none"
        />
        <Button type="submit" variant="secondary" size="sm">
          Check
        </Button>
      </div>
    </form>
  );
}
