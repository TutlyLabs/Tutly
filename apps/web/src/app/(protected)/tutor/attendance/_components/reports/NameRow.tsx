"use client";

import { ArrowRight, Check, Search } from "lucide-react";

import { PersonPicker, type Person } from "@/components/teach/PersonPicker";
import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { SectionAction } from "@tutly/ui/section";
import type { Suggestion } from "@tutly/utils/attendance";

const BECAUSE: Record<Suggestion["because"], string> = {
  SAME_NAME: "Same name",
  NAME_AND_DIGITS: "Name and last digits fit",
  NAME: "Name fits",
  SETTLED_BEFORE: "Placed like this before",
};

/** A typed name on the left, and who it may be on the right. */
export function NameRow({
  name,
  where,
  hint,
  students,
  suggestion,
  answer,
  onAnswer,
}: {
  name: string;
  /** Such as "in 3 reports". */
  where: string;
  /** Below the search, when nobody fits. */
  hint?: string;
  students: readonly Person[];
  suggestion: Suggestion | null;
  /** A username, `null` for left out, `undefined` while it is open. */
  answer: string | null | undefined;
  onAnswer: (username: string | null | undefined) => void;
}) {
  const isOpen = answer === undefined;
  const person = students.find(
    ({ username }) => username === (answer ?? suggestion?.username),
  );
  const isSuggested = isOpen || answer === suggestion?.username;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3.25 md:grid-cols-[minmax(0,15.625rem)_1.125rem_minmax(0,1fr)_auto] md:gap-x-4">
      <p className="min-w-0 leading-[1.35] max-md:col-span-full max-md:flex max-md:items-baseline max-md:gap-2.5">
        <b className="text-small block truncate font-mono font-[550]">{name}</b>
        <span className="text-muted-foreground shrink-0 text-[0.84375rem]">
          {where}
        </span>
      </p>
      <ArrowRight
        aria-hidden
        className="text-muted-foreground size-4.5 max-md:hidden"
      />
      {answer === null ? (
        <p className="text-muted-foreground">Left out</p>
      ) : person ? (
        <div className="flex min-w-0 items-center gap-3">
          <PersonAvatar
            accountId={person.id ?? person.username}
            src={person.image}
            size={40}
          />
          <p className="min-w-0">
            <span className="text-item line-clamp-2">
              {person.name}{" "}
              <span className="text-muted-foreground text-small ml-1 font-[450] tracking-normal max-md:ml-0 max-md:block">
                {person.username}
              </span>
            </span>
            <span className="text-muted-foreground text-small block max-md:hidden">
              {isSuggested && suggestion
                ? BECAUSE[suggestion.because]
                : "Chosen by you"}
            </span>
          </p>
        </div>
      ) : (
        <div>
          <PersonPicker people={students} onPick={onAnswer}>
            <Button variant="secondary" className="bg-track">
              <Search />
              Search a student
            </Button>
          </PersonPicker>
          {hint && (
            <p className="text-muted-foreground text-small mt-1.25">{hint}</p>
          )}
        </div>
      )}
      <div className="flex items-center gap-3.5">
        {!isOpen ? (
          <>
            <SectionAction onClick={() => onAnswer(undefined)}>
              Undo
            </SectionAction>
            <Check
              aria-label="Settled"
              className="text-success mx-2 size-4.5"
            />
          </>
        ) : person ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onAnswer(person.username)}
            >
              Yes
            </Button>
            <PersonPicker
              people={students}
              onPick={onAnswer}
              onNobody={() => onAnswer(null)}
            >
              <SectionAction>Someone else</SectionAction>
            </PersonPicker>
          </>
        ) : (
          <SectionAction onClick={() => onAnswer(null)}>
            Leave out
          </SectionAction>
        )}
      </div>
    </li>
  );
}

/** "12 to 60 minutes" */
export const minutesWords = (shortest: number, longest: number) =>
  shortest === longest
    ? `${longest} ${longest === 1 ? "minute" : "minutes"}`
    : `${shortest} to ${longest} minutes`;
