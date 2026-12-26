"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChartNoAxesColumn,
  Check,
  ChevronLeft,
  CloudOff,
  MessageCircle,
  Pencil,
} from "lucide-react";
import { useState } from "react";

import { Exercise, type ExerciseEvent } from "@/components/exercise/Exercise";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

type Around = RouterOutputs["exercises"]["around"];

const hrefOf = (id: string) => `/exercises/solve?id=${id}`;

/** The exercises of the class or the topic: solved, this one, still open. */
function Chain({
  exercises,
  id,
}: {
  exercises: Around["exercises"];
  id: string;
}) {
  const number = exercises.findIndex((other) => other.id === id) + 1;
  return (
    <nav
      aria-label={`Exercise ${number} of ${exercises.length}`}
      className="min-w-0 overflow-x-auto md:ml-3.5"
    >
      <ol className="flex gap-1 md:gap-1.5">
        {exercises.map((exercise, index) => {
          const isHere = exercise.id === id;
          return (
            <li key={exercise.id}>
              <Link
                href={hrefOf(exercise.id)}
                replace
                title={exercise.title}
                aria-current={isHere ? "page" : undefined}
                className={cn(
                  "bg-soft text-muted-foreground grid size-6 place-items-center rounded-full text-xs font-semibold md:size-7 md:text-[0.8125rem]",
                  exercise.isSolved && "text-foreground",
                  isHere && "bg-primary text-primary-foreground",
                )}
              >
                {exercise.isSolved && !isHere ? (
                  <Check
                    className="size-3.5"
                    aria-label={`${index + 1}, solved`}
                  />
                ) : (
                  index + 1
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Back to where the exercise belongs: its class, its course, or the list. */
function placeOf(around: Around | undefined) {
  if (around?.isPractice)
    return { title: around.topic ?? "Exercises", href: "/exercises" };
  if (around?.class && around.courseId)
    return {
      title: classTitle(around.class.title),
      href: `/courses/class?id=${around.courseId}&classId=${around.class.id}`,
    };
  return {
    title: around?.courseTitle ?? "Assignments",
    href: "/assignments",
  };
}

export default function SolvePage({ id }: { id: string }) {
  const router = useRouter();
  const { data: around } = api.exercises.around.useQuery({ id });
  const { data: exercise } = api.exercises.open.useQuery({ id });
  const [isSaved, setIsSaved] = useState<boolean | null>(null);

  const onEvent = (event: ExerciseEvent) => {
    if (event.kind === "saved") setIsSaved(true);
    if (event.kind === "notSaved") setIsSaved(false);
  };
  const place = placeOf(around);
  const others = around?.exercises ?? [];
  const here = others.findIndex((other) => other.id === id);
  const next =
    others.slice(here + 1).find(({ isSolved }) => !isSolved) ??
    others.find((other) => other.id !== id && !other.isSolved);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 pr-3 pl-2 md:h-16 md:gap-3 md:pr-5 md:pl-3.5">
        <Link
          href={place.href}
          className="flex shrink-0 items-center gap-1 text-[1.0625rem] font-semibold tracking-[-0.015em]"
        >
          <span className="grid size-9 place-items-center">
            <ChevronLeft className="size-5.5" aria-label="Back to" />
          </span>
          <span className="max-w-40 truncate md:max-w-80">{place.title}</span>
        </Link>
        {others.length > 1 && <Chain exercises={others} id={id} />}
        <span
          role="status"
          className="text-muted-foreground text-small mr-1.5 ml-auto flex shrink-0 items-center gap-1.25"
        >
          {isSaved === false ? (
            <>
              <CloudOff className="size-4" />
              <span className="max-md:sr-only">Kept on this device</span>
            </>
          ) : (
            (isSaved || exercise?.saved) && (
              <>
                <Check className="size-4" />
                <span className="max-md:sr-only">Saved</span>
              </>
            )
          )}
        </span>
        {exercise?.canEdit && (
          <>
            <Button asChild variant="secondary" className={SMALL_ON_PHONE}>
              <Link href={`/exercises/results?id=${id}`}>
                <ChartNoAxesColumn className="size-4.25" />
                <span className="max-md:sr-only">How it went</span>
              </Link>
            </Button>
            <Button asChild variant="secondary" className={SMALL_ON_PHONE}>
              <Link href={`/exercises/edit?id=${id}`}>
                <Pencil className="size-4.25" />
                <span className="max-md:sr-only">Edit</span>
              </Link>
            </Button>
          </>
        )}
        {around?.chatId && !exercise?.canEdit && (
          <Button asChild variant="secondary" className={SMALL_ON_PHONE}>
            <Link href={`/community?g=${around.chatId}`}>
              <MessageCircle className="size-4.25" />
              <span className="max-md:sr-only">Ask</span>
            </Link>
          </Button>
        )}
      </header>
      <div className="min-h-0 flex-1">
        <Exercise
          key={id}
          id={id}
          onEvent={onEvent}
          onNext={next && (() => router.replace(hrefOf(next.id)))}
        />
      </div>
    </div>
  );
}

const SMALL_ON_PHONE = "max-md:size-9.5 max-md:!px-0";
