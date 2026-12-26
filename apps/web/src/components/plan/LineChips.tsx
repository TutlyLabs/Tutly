import type { LucideIcon } from "lucide-react";
import { CalendarDays, Clock, Flag, Repeat, Timer, X } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { cn } from "@tutly/utils";
import { repeatLabel } from "@tutly/utils/planner";

import type { Line } from "./use-line";
import { clockWords, dayWords, dueWords, minuteWords } from "./words";

export const CHIP =
  "bg-track relative inline-flex h-8.5 shrink-0 cursor-pointer items-center gap-1.75 rounded-full pr-3.25 pl-2.75 text-small font-[550] whitespace-nowrap transition-colors duration-150 after:absolute after:-inset-1 hover:bg-(--quiet-hover) [&_svg]:size-4 [&_svg]:shrink-0";

/** One thing that was understood. Pressing it makes plain text of it again. */
function Found({
  icon: Icon,
  children,
  onIgnore,
}: {
  icon: LucideIcon;
  children: string;
  onIgnore: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onIgnore}
      aria-label={`${children}, not meant`}
      className={cn(CHIP, "group pr-2.25")}
    >
      <Icon aria-hidden />
      {children}
      <X
        aria-hidden
        className="text-muted-foreground group-hover:text-foreground !size-3.5"
      />
    </button>
  );
}

const REPEATS = ["every day", "every weekday", "every week", "every month"];
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Below the line: what was understood, and how it can repeat. */
export function LineChips({ line, now }: { line: Line; now: Date }) {
  const { text, setText, ignore } = line;
  const { day, time, due, repeat, minutes, found } = line.line;
  const has = (kind: (typeof found)[number]["kind"]) =>
    found.some((words) => words.kind === kind);
  return (
    <>
      {due ? (
        <Found
          icon={Flag}
          onIgnore={() => {
            ignore("day");
            ignore("time");
          }}
        >
          {dueWords(due, now)}
        </Found>
      ) : (
        <>
          {has("day") && day && (
            <Found icon={CalendarDays} onIgnore={() => ignore("day")}>
              {dayWords(day, now)}
            </Found>
          )}
          {has("time") && time && (
            <Found icon={Clock} onIgnore={() => ignore("time")}>
              {clockWords(time)}
            </Found>
          )}
        </>
      )}
      {has("length") && minutes && (
        <Found icon={Timer} onIgnore={() => ignore("length")}>
          {minuteWords(minutes)}
        </Found>
      )}
      {repeat ? (
        <Found icon={Repeat} onIgnore={() => ignore("repeat")}>
          {repeatLabel(repeat)}
        </Found>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(CHIP, "text-muted-foreground outline-none")}
          >
            <Repeat aria-hidden />
            Repeat
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            // Back to the text, to go on typing.
            onCloseAutoFocus={(event) => event.preventDefault()}
          >
            {REPEATS.map((words) => (
              <DropdownMenuItem
                key={words}
                onSelect={() => setText(`${text.trimEnd()} ${words}`)}
              >
                {capital(words)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}
