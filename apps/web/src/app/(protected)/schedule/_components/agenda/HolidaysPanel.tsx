import { Panel } from "@tutly/ui/panel";
import { SectionAction } from "@tutly/ui/section";

import type { Holiday } from "./items";
import { daysWords } from "./items";

const SHOWN = 6;

export function HolidaysPanel({
  holidays,
  canAdd,
  onAdd,
  onEdit,
}: {
  /** The next ones. */
  holidays: Holiday[];
  canAdd: boolean;
  onAdd: () => void;
  onEdit: (holiday: Holiday) => void;
}) {
  if (holidays.length === 0 && !canAdd) return null;
  return (
    <Panel>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold tracking-[-0.015em]">
          Holidays
        </h2>
        {canAdd && <SectionAction onClick={onAdd}>Add</SectionAction>}
      </div>
      {holidays.length === 0 && (
        <p className="text-muted-foreground text-[0.90625rem]">None planned.</p>
      )}
      <ul>
        {holidays.slice(0, SHOWN).map((holiday) => (
          <li
            key={holiday.id}
            className="flex justify-between gap-3 py-1.5 text-[0.90625rem]"
          >
            {holiday.canEdit ? (
              <button
                type="button"
                onClick={() => onEdit(holiday)}
                aria-label={`Change ${holiday.title}`}
                className="text-muted-foreground hover:text-foreground relative cursor-pointer text-left underline-offset-4 transition-colors duration-150 after:absolute after:-inset-1.5 hover:underline"
              >
                {holiday.title}
              </button>
            ) : (
              <span className="text-muted-foreground">{holiday.title}</span>
            )}
            <span className="text-right font-semibold">
              {daysWords(holiday)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
