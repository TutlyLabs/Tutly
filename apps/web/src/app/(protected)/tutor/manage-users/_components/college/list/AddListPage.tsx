"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { useHeading } from "@/components/shell/heading";
import { useRefresh } from "@/hooks/use-refresh";
import { Parts } from "@tutly/ui/parts";

import { EVERYBODY } from "../hrefs";
import { PasswordsOnTheWay } from "../passwords/PasswordsOnTheWay";
import { useMakePasswords } from "../passwords/use-make-passwords";
import { CheckList, type Added } from "./CheckList";
import { ChooseList, type Source } from "./ChooseList";

const between = ([fewest, most]: [number, number]) =>
  fewest === most
    ? `${most}`
    : `${fewest} ${most - fewest === 1 ? "or" : "to"} ${most}`;

/** A list of people in three steps: the list, its columns, first passwords. */
export function AddListPage({ courseId }: { courseId: string | undefined }) {
  const back = courseId ? `/courses/manage?id=${courseId}` : EVERYBODY;
  useHeading("Add people", back);
  const router = useRouter();
  const refresh = useRefresh();
  const [source, setSource] = useState<Source>();
  const [added, setAdded] = useState<Added>();
  const making = useMakePasswords();

  const onAdded = (result: Added) => {
    setAdded(result);
    refresh();
    if (result.created.length > 0) void making.make(result.created);
  };
  if (added) {
    const { created, known, course, perMentor } = added;
    return (
      <PasswordsOnTheWay
        making={making}
        title={
          created.length + known === 1
            ? "1 person is in"
            : `${created.length + known} people are in`
        }
        detail={
          <Parts>
            {created.length > 0 && `${created.length} new`}
            {known > 0 && `${known} on Tutly already`}
            {course}
            {perMentor && `${between(perMentor)} more for each mentor`}
          </Parts>
        }
        onDone={() => router.push(back)}
      />
    );
  }
  return (
    <div className="mx-auto max-w-[73.5rem]">
      {source ? (
        <CheckList
          source={source}
          courseId={courseId}
          onBack={() => setSource(undefined)}
          onAdded={onAdded}
        />
      ) : (
        <ChooseList courseId={courseId} onChosen={setSource} />
      )}
    </div>
  );
}
