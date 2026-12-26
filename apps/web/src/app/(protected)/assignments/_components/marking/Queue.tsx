"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

import { SearchBox } from "@/components/teach/SearchBox";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import type { QueueItem } from "./Stage";

/** From here on the list gets a search. */
const MANY = 12;
const SHOWN = 200;

export function Queue({
  items,
  current,
  onChoose,
}: {
  items: readonly QueueItem[];
  current: string;
  onChoose: (id: string) => void;
}) {
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<"all" | "failed">("all");
  const chosen = useRef<HTMLLIElement>(null);
  useEffect(() => {
    chosen.current?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const toMark = items.filter(({ isMarked }) => !isMarked).length;
  const isFailed = ({ tests }: QueueItem) =>
    tests !== null && tests.passed < tests.total;
  const failed = items.filter(isFailed).length;
  const search = text.trim().toLowerCase();
  const listed = items.filter(
    (item) =>
      (filter === "all" || isFailed(item)) &&
      (!search ||
        `${item.person.name} ${item.person.username}`
          .toLowerCase()
          .includes(search)),
  );
  return (
    <nav aria-label="Hand-ins" className="flex min-h-0 flex-col max-lg:hidden">
      <h2 className="px-2 pt-2.5 pb-2 text-[0.9375rem] font-semibold">
        {toMark > 0 ? `${toMark} to mark` : "All marked"}
      </h2>
      {items.length > MANY && (
        <div className="mb-1.5 space-y-2.5">
          <SearchBox
            label="Name or roll number"
            value={text}
            onChange={setText}
            className="h-9.5"
          />
          {failed > 0 && (
            <TabRow<"all" | "failed">
              quiet
              label="Which hand-ins"
              tabs={[
                { name: "all", label: "All" },
                { name: "failed", label: "Tests failed", count: failed },
              ]}
              value={filter}
              onChange={setFilter}
            />
          )}
        </div>
      )}
      <ol className="min-h-0 flex-1 overflow-y-auto">
        {listed.slice(0, SHOWN).map((item) => {
          const { id, person, own, isByTests, attempt, attempts } = item;
          const isCurrent = id === current;
          return (
            <li key={id} ref={isCurrent ? chosen : undefined}>
              <button
                type="button"
                aria-current={isCurrent || undefined}
                onClick={() => onChoose(id)}
                className={cn(
                  "flex h-12.5 w-full cursor-pointer items-center gap-2.5 rounded-xl pr-2.5 pl-2 text-left text-[0.90625rem]",
                  isCurrent
                    ? "bg-soft font-[650]"
                    : "hover:bg-soft/60 font-medium",
                )}
              >
                <PersonAvatar
                  accountId={person.id}
                  src={person.image}
                  size={34}
                />
                <span className="min-w-0 flex-1 truncate">
                  {person.name}
                  {attempts > 1 && (
                    <span className="text-muted-foreground block truncate text-[0.78125rem] font-normal">
                      Attempt {attempt}
                    </span>
                  )}
                </span>
                {own !== null ? (
                  <span className="text-muted-foreground text-small font-semibold">
                    {own}
                  </span>
                ) : (
                  isByTests && (
                    <Check
                      aria-label="Marked by the tests"
                      className="text-muted-foreground size-4"
                    />
                  )
                )}
              </button>
            </li>
          );
        })}
      </ol>
      {listed.length === 0 && (
        <p className="text-muted-foreground px-2 py-3 text-[0.90625rem]">
          Nobody here.
        </p>
      )}
    </nav>
  );
}
