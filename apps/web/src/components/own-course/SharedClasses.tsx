"use client";

import { useState } from "react";
import { Play } from "lucide-react";

import { TakePanel } from "@/components/share/TakePanel";
import {
  classesWords,
  endOfCourse,
  lengthOf,
  lengthWords,
} from "@/lib/own-course/words";
import { useNow } from "@/lib/planner/use-now";
import type { RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { RowMark } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { dayKeyOf } from "@tutly/utils/engagement";

import { Some } from "./ClassRows";
import { CourseHead } from "./CourseHead";

type SharedCourse = RouterOutputs["ownCourses"]["shared"];

const SHOWN = 9;
const USUAL_PER_WEEK = 3;
const MOST_PER_WEEK = 50;

/** The course of somebody else at zero. Its videos play right here. */
export function SharedClasses({
  course,
  note,
  isBusy,
  onTake,
}: {
  course: SharedCourse;
  /** Below the button: what happens then. */
  note: string;
  isBusy?: boolean;
  onTake: (perWeek: number) => void;
}) {
  const { title, madeBy, sharedBy, classes } = course;
  const today = dayKeyOf(useNow());
  const [perWeek, setPerWeek] = useState(course.perWeek ?? USUAL_PER_WEEK);
  const [playing, setPlaying] = useState<number | null>(null);
  const length = lengthOf(classes);
  const current = playing === null ? undefined : classes[playing];
  return (
    <div className="mx-auto max-w-[73.5rem] max-lg:pb-48">
      <CourseHead
        title={title}
        facts={[
          classesWords(classes.length) +
            (length ? `, ${lengthWords(length)}` : ""),
          madeBy && `From ${madeBy}`,
          `Shared by ${sharedBy}`,
        ]}
      />
      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          {current?.src && (
            <div className="mb-7">
              <iframe
                key={current.src}
                src={current.src}
                title={current.title}
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
                className="bg-track aspect-video w-full rounded-(--radius)"
              />
              <p className="text-item mt-3">{current.title}</p>
              <p className="text-muted-foreground text-small">
                Class {(playing ?? 0) + 1}
              </p>
            </div>
          )}
          <Section title="Classes" className="mt-0">
            <Some items={classes} most={SHOWN}>
              {(item, index) => {
                const length =
                  item.lengthSec !== null && lengthWords(item.lengthSec);
                const isFirst = index === 0 && playing === null && item.src;
                return (
                  <li
                    key={index}
                    className="relative flex items-center gap-3 py-2 md:gap-3.5"
                  >
                    <RowMark
                      className={
                        index === playing
                          ? "bg-foreground text-background"
                          : undefined
                      }
                    >
                      {index + 1}
                    </RowMark>
                    <div className="min-w-0 flex-1">
                      <p className="text-item line-clamp-2">{item.title}</p>
                      {isFirst && length && (
                        <p className="text-muted-foreground text-small">
                          {length}
                        </p>
                      )}
                    </div>
                    {isFirst ? (
                      <Button variant="secondary" onClick={() => setPlaying(0)}>
                        <Play className="fill-current" />
                        Watch
                      </Button>
                    ) : (
                      <>
                        {length && (
                          <span className="text-muted-foreground text-small shrink-0">
                            {length}
                          </span>
                        )}
                        {item.src && index !== playing && (
                          <button
                            type="button"
                            aria-label={`Watch ${item.title}`}
                            onClick={() => {
                              setPlaying(index);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="absolute inset-0 cursor-pointer rounded-xl"
                          />
                        )}
                      </>
                    )}
                  </li>
                );
              }}
            </Some>
          </Section>
        </div>
        <TakePanel
          question="How many a week?"
          value={perWeek}
          max={MOST_PER_WEEK}
          unit="a week"
          onChange={setPerWeek}
          end={endOfCourse(classes.length, perWeek, today)}
          note={note}
          isBusy={isBusy}
          onTake={() => onTake(perWeek)}
        />
      </div>
    </div>
  );
}
