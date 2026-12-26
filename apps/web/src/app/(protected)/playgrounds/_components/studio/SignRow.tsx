import { Undo2 } from "lucide-react";

import { cn } from "@tutly/utils";

import { signsFor } from "./signs";

const KEY =
  "bg-background dark:bg-raised grid h-9.5 min-w-8.5 flex-1 cursor-pointer place-items-center rounded-[0.5625rem] px-1.5 font-mono text-[0.9375rem] font-medium active:opacity-60";

/** The signs that phones hide, and the way back they do not have. */
export function SignRow({
  path,
  onSign,
  onUndo,
}: {
  path: string;
  onSign: (sign: string) => void;
  onUndo: () => void;
}) {
  // Keeps the focus, and with it the keyboard, in the editor.
  const stay = (event: React.PointerEvent) => event.preventDefault();
  return (
    <div className="bg-track flex shrink-0 gap-1.5 overflow-x-auto px-2.5 py-2">
      <button
        type="button"
        aria-label="Undo"
        onPointerDown={stay}
        onClick={onUndo}
        className={KEY}
      >
        <Undo2 className="size-4.25" />
      </button>
      {["Tab", ...signsFor(path)].map((sign) => (
        <button
          key={sign}
          type="button"
          onPointerDown={stay}
          onClick={() => onSign(sign === "Tab" ? "  " : sign)}
          className={cn(KEY, sign === "Tab" && "min-w-13")}
        >
          {sign}
        </button>
      ))}
    </div>
  );
}
