"use client";

import { useState } from "react";

import type {
  CoursePerson,
  OpenName,
  SettledName,
} from "@tutly/utils/attendance";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";

interface OpenNamesProps {
  names: OpenName[];
  /** Placed by hand in this report, until it is uploaded. */
  placed: SettledName[];
  students: CoursePerson[];
  onPlace: (name: string, username: string) => void;
  onUndo: (name: string) => void;
}

/** Names of a meeting report that match no student, for staff to place. */
export default function OpenNames({
  names,
  placed,
  students,
  onPlace,
  onUndo,
}: OpenNamesProps) {
  if (names.length + placed.length === 0) return null;
  return (
    <section
      aria-label="Names without a student"
      className="bg-card mx-auto my-4 w-full max-w-7xl rounded-xl border p-4 shadow-sm"
    >
      <h2 className="text-sm font-semibold">
        {names.length === 0
          ? "Every name is placed"
          : names.length === 1
            ? "1 name matches no student"
            : `${names.length} names match no student`}
      </h2>
      <p className="text-muted-foreground mt-1 text-xs sm:text-sm">
        {names.length === 0
          ? "Check them before you upload: they are remembered for the next report."
          : "Their time counts once you place them. You can also upload now: the names stay saved with the class."}
      </p>
      <datalist id="students-of-course">
        {students.map(({ username, name }) => (
          <option key={username} value={username}>
            {name}
          </option>
        ))}
      </datalist>
      <ul className="mt-3 divide-y">
        {names.map((open) => (
          <OpenNameRow
            key={open.name}
            open={open}
            students={students}
            onPlace={(username) => onPlace(open.name, username)}
          />
        ))}
        {placed.map(({ name, username }) => (
          <li
            key={name}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-xs sm:text-sm"
          >
            <span className="min-w-0 flex-1 basis-40 break-words">
              <span className="font-medium">{name}</span>
              <span className="text-muted-foreground">
                {" "}
                →{" "}
                {
                  students.find((student) => student.username === username)
                    ?.name
                }{" "}
                ({username})
              </span>
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-10 sm:h-8"
              aria-label={`Undo ${name}`}
              onClick={() => onUndo(name)}
            >
              Undo
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OpenNameRow({
  open: { name, minutes, suggestion },
  students,
  onPlace,
}: {
  open: OpenName;
  students: CoursePerson[];
  onPlace: (username: string) => void;
}) {
  const [typed, setTyped] = useState("");
  const find = (username: string | undefined) =>
    students.find(
      (student) =>
        student.username.toLowerCase() === username?.trim().toLowerCase(),
    );
  const guess = find(suggestion?.username);
  const chosen = find(typed);

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-xs sm:text-sm">
      <span className="min-w-0 flex-1 basis-40 font-medium break-words">
        {name}
      </span>
      <span className="text-muted-foreground tabular-nums">{minutes} min</span>
      {guess && (
        <Button
          variant="outline"
          size="sm"
          className="h-auto min-h-10 max-w-full text-left whitespace-normal sm:min-h-8"
          onClick={() => onPlace(guess.username)}
        >
          It is {guess.name} ({guess.username})
        </Button>
      )}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (chosen) onPlace(chosen.username);
        }}
      >
        <Input
          aria-label={`Roll number of ${name}`}
          placeholder="Roll number"
          list="students-of-course"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          className="h-10 w-40 sm:h-8"
        />
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          disabled={!chosen}
          className="h-10 sm:h-8"
        >
          Place
        </Button>
      </form>
    </li>
  );
}
