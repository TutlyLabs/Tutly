import { Input } from "@tutly/ui/input";

import { MAX_MARK, typedMark } from "@/lib/marks";

export function MarkInput({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (mark: string) => void;
  className?: string;
}) {
  return (
    <Input
      type="number"
      aria-label={`Score out of ${MAX_MARK}`}
      value={value}
      onChange={(e) => {
        // A half typed number reads as "", which would clear the mark.
        if (e.target.validity.badInput) return;
        const mark = typedMark(e.target.value);
        if (mark !== null) onChange(mark);
      }}
      min={0}
      max={MAX_MARK}
      className={className}
    />
  );
}
