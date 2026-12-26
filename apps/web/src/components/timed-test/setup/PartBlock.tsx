"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  EllipsisVertical,
  Layers,
  Pencil,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";

import { plural } from "@/lib/plural";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { Row, Rows } from "@tutly/ui/row";
import { formatMark } from "@tutly/utils/papers";

import type { Item, Part, Sources } from "./test-form";
import { plainText } from "../question-text";
import { MarksField } from "./MarksField";
import { PartDialog } from "./PartDialog";
import { KIND_WORDS, moveTo, partWords, sourceOf } from "./test-form";

const SHOWN = 3;

export type Way = "bank" | "new" | "import";

const MORE =
  "text-muted-foreground hover:text-foreground -mr-2 grid h-10 w-8 shrink-0 cursor-pointer place-items-center rounded-full";

const WAYS: { way: Way; icon: typeof Layers; name: string; note: string }[] = [
  {
    way: "bank",
    icon: Layers,
    name: "From your questions",
    note: "What you and your colleagues have",
  },
  { way: "new", icon: Pencil, name: "A new one", note: "Seven kinds" },
  {
    way: "import",
    icon: ClipboardList,
    name: "Paste or import",
    note: "Text, Word, Excel",
  },
];

/** The three ways to a question, open while a part has none. */
function Ways({
  bankSize,
  onAdd,
}: {
  bankSize: number | undefined;
  onAdd: (way: Way) => void;
}) {
  return (
    <div className="mt-3.5 grid gap-2.5 md:grid-cols-3">
      {WAYS.map(({ way, icon: Icon, name, note }) => (
        <button
          key={way}
          type="button"
          onClick={() => onAdd(way)}
          className="bg-panel hover:bg-soft rounded-box flex cursor-pointer items-center gap-3.25 px-4 py-3.5 text-left leading-[1.35] transition-colors duration-150"
        >
          <Icon aria-hidden className="text-muted-foreground size-5 shrink-0" />
          <span className="min-w-0">
            <b className="block text-[0.9375rem] font-semibold">{name}</b>
            <span className="text-muted-foreground text-[0.84375rem]">
              {way === "bank" && bankSize !== undefined
                ? `${bankSize.toLocaleString("en-IN")} so far`
                : note}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Marks({
  item,
  label,
  onChange,
}: {
  item: Item;
  label: string;
  onChange: (points: number) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Marks for ${label}: ${formatMark(item.points)}`}
        className="text-muted-foreground hover:text-foreground hover:bg-soft h-9 min-w-9 shrink-0 cursor-pointer rounded-full px-2 text-[0.90625rem] tabular-nums"
      >
        {formatMark(item.points)}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-44 p-3">
        <MarksField
          aria-label="Marks"
          autoFocus
          value={item.points}
          onChange={(points) => points && onChange(points)}
        />
      </PopoverContent>
    </Popover>
  );
}

/** One part of a test with its questions. */
export function PartBlock({
  part,
  name,
  first,
  sources,
  bankSize,
  isOnly,
  isLocked,
  onChange,
  onMove,
  onDelete,
  onAdd,
  onOpen,
}: {
  part: Part;
  name: string;
  /** The number of its first question. */
  first: number;
  sources: Sources;
  bankSize: number | undefined;
  /** The only part, so it can be neither moved nor deleted. */
  isOnly: boolean;
  /** Somebody has started, so nothing can change any more. */
  isLocked: boolean;
  onChange: (part: Part) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
  onAdd: (way: Way) => void;
  /** Opens a question of the bank. */
  onOpen: (questionId: string) => void;
}) {
  const [isAll, setIsAll] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const { items, pick } = part;
  const isEmpty = items.length === 0;
  const shown = isAll ? items : items.slice(0, SHOWN);
  const rest = items.length - shown.length;
  const change = (item: Item) =>
    onChange({
      ...part,
      items: items.map((other) => (other.id === item.id ? item : other)),
    });

  return (
    <section className="mt-8 first:mt-0">
      <header className="border-line flex items-center gap-1.5 border-b pb-2">
        <div className="min-w-0 flex-1 leading-[1.35]">
          <h2 className="text-section">{name}</h2>
          <p className="text-muted-foreground text-[0.90625rem]">
            {partWords(part)}
          </p>
        </div>
        {!isLocked && (
          <>
            {!isEmpty && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="sm">
                    <Plus />
                    Add questions
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {WAYS.map(({ way, icon: Icon, name: words }) => (
                    <DropdownMenuItem key={way} onSelect={() => onAdd(way)}>
                      <Icon />
                      {words}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`More for ${name}`}
                className={MORE}
              >
                <EllipsisVertical className="size-4.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setIsEditing(true)}>
                  <Settings2 />
                  Name and marks
                </DropdownMenuItem>
                {!isOnly && (
                  <>
                    <DropdownMenuItem onSelect={() => onMove(-1)}>
                      <ArrowUp />
                      Move up
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => onMove(1)}>
                      <ArrowDown />
                      Move down
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={onDelete}>
                      <Trash2 />
                      Delete the part
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </header>
      {isEmpty ? (
        !isLocked && <Ways bankSize={bankSize} onAdd={onAdd} />
      ) : (
        <Rows>
          {shown.map((item, index) => {
            const source = sources[sourceOf(item)];
            const number = first + index;
            const title = source
              ? plainText(source.text)
              : "This question is gone";
            return (
              <Row
                key={item.id}
                lead={
                  <span className="bg-soft text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full text-[0.84375rem] font-semibold">
                    {number}
                  </span>
                }
                title={title}
                facts={source && KIND_WORDS[source.kind]}
                className="py-2.5"
              >
                {isLocked ? (
                  <span className="text-muted-foreground text-[0.90625rem]">
                    {formatMark(item.points)}
                  </span>
                ) : (
                  <Marks
                    item={item}
                    label={`question ${number}`}
                    onChange={(points) => change({ ...item, points })}
                  />
                )}
                {!isLocked && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`More for question ${number}`}
                      className={MORE}
                    >
                      <EllipsisVertical className="size-4.5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {item.question && source && (
                        <DropdownMenuItem
                          onSelect={() => onOpen(item.question!)}
                        >
                          <Pencil />
                          Open
                        </DropdownMenuItem>
                      )}
                      {index > 0 && (
                        <DropdownMenuItem
                          onSelect={() =>
                            onChange({
                              ...part,
                              items: moveTo(items, index, index - 1),
                            })
                          }
                        >
                          <ArrowUp />
                          Move up
                        </DropdownMenuItem>
                      )}
                      {index < items.length - 1 && (
                        <DropdownMenuItem
                          onSelect={() =>
                            onChange({
                              ...part,
                              items: moveTo(items, index, index + 1),
                            })
                          }
                        >
                          <ArrowDown />
                          Move down
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => {
                          const left = items.filter(({ id }) => id !== item.id);
                          onChange({
                            ...part,
                            items: left,
                            pick:
                              pick !== undefined && pick < left.length
                                ? pick
                                : undefined,
                          });
                        }}
                      >
                        <Trash2 />
                        Take out
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </Row>
            );
          })}
        </Rows>
      )}
      {items.length > SHOWN && (
        <p className="text-muted-foreground pt-2 pl-11.5 text-[0.90625rem]">
          <button
            type="button"
            onClick={() => setIsAll(!isAll)}
            className="hover:text-foreground cursor-pointer underline-offset-4 hover:underline"
          >
            {isAll ? "Show fewer" : `${rest.toLocaleString("en-IN")} more`}
          </button>
          {pick !== undefined && `. Everybody gets ${pick} of them.`}
        </p>
      )}
      {isEditing && (
        <PartDialog
          part={part}
          onClose={() => setIsEditing(false)}
          onSave={(changed) => {
            onChange(changed);
            setIsEditing(false);
          }}
        />
      )}
      <span className="sr-only" role="status">
        {plural(items.length, "question")} in {name}
      </span>
    </section>
  );
}
