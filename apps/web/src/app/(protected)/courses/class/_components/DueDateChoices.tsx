"use client";

import { DUE_CHOICES, indiaDay } from "@/lib/due-date";
import { Button } from "@tutly/ui/button";

export function DueDateChoices({
  value,
  onChange,
  disabled,
}: {
  value: string | undefined;
  onChange: (day: string) => void;
  disabled?: boolean;
}) {
  const today = new Date();
  const choices = [
    ...DUE_CHOICES.map(({ label, days }) => ({
      label,
      day: indiaDay(today, days),
    })),
    { label: "No due date", day: "" },
  ];

  return (
    <div
      role="group"
      aria-label="Quick due dates"
      className="flex flex-wrap gap-1.5"
    >
      {choices.map(({ label, day }) => {
        const isChosen = !!day && day === value;
        return (
          <Button
            key={label}
            type="button"
            size="sm"
            variant={isChosen ? "default" : "outline"}
            aria-pressed={day ? isChosen : undefined}
            disabled={disabled}
            onClick={() => onChange(day)}
            className="h-8 rounded-full px-3 text-xs"
          >
            {label}
          </Button>
        );
      })}
    </div>
  );
}
