"use client";

import * as React from "react";
import * as RadioGroup from "@radix-ui/react-radio-group";

import { cn } from "@tutly/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Switches between a few views of the same content. */
export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: SegmentedOption<T>[];
  label: string;
  className?: string;
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = React.useState<{ x: number; w: number } | null>(
    null,
  );

  React.useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const measure = () => {
      const active = node.querySelector<HTMLElement>("[data-state=checked]");
      if (active) setThumb({ x: active.offsetLeft, w: active.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [value, options]);

  return (
    <div
      className={cn(
        "-mx-4 max-w-[100vw] scrollbar-none overflow-x-auto px-4 sm:mx-0 sm:max-w-full sm:px-0",
        className,
      )}
    >
      <RadioGroup.Root
        ref={root}
        value={value}
        onValueChange={(next) => onValueChange(next as T)}
        aria-label={label}
        orientation="horizontal"
        className="bg-muted relative inline-flex h-10 items-center rounded-full p-[3px]"
      >
        {thumb && (
          <span
            aria-hidden
            className="bg-background dark:bg-input absolute top-[3px] bottom-[3px] left-0 rounded-full shadow-sm transition-[transform,width] duration-200"
            style={{ width: thumb.w, transform: `translateX(${thumb.x}px)` }}
          />
        )}
        {options.map((option) => (
          <RadioGroup.Item
            key={option.value}
            value={option.value}
            className="text-muted-foreground hover:text-foreground data-[state=checked]:text-foreground focus-visible:ring-ring relative z-10 flex h-full cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap outline-none focus-visible:ring-2"
          >
            {option.label}
            {option.count !== undefined && (
              <span className="text-xs opacity-70">{option.count}</span>
            )}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
