"use client";

import { Smartphone } from "lucide-react";

import { indiaDay } from "@/lib/due-date";
import { fullDate, timeOfDay } from "@/lib/when";
import { Section, SectionAction } from "@tutly/ui/section";
import { PAPER_LIMITS } from "@tutly/utils/papers";

import type { PaperInput, Sources, TestForm } from "./test-form";
import { Pick, PickMoment, PickNumber } from "./Pick";
import {
  allItems,
  atIndia,
  closeAt,
  indiaClock,
  moveOpening,
  sourceOf,
} from "./test-form";

const MINUTE = 60_000;
const USUAL_MINUTES = [10, 15, 20, 30, 45, 60, 75, 90, 120];
const YES = "yes";
const NO = "no";

const Sentence = ({
  note,
  children,
}: {
  note?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <li className="py-3.25">
    <p className="text-[1.03125rem] leading-[2.2] tracking-[-0.005em]">
      {children}
    </p>
    {note && (
      <p className="text-muted-foreground mt-0.25 text-[0.90625rem] leading-[1.45]">
        {note}
      </p>
    )}
  </li>
);

const Sentences = ({ children }: { children: React.ReactNode }) => (
  <ul className="divide-line divide-y">{children}</ul>
);

const ORDERS = [
  { value: "all", label: "in another order" },
  { value: "questions", label: "in another order, the options as they are" },
  { value: "none", label: "in the same order" },
] as const;

const WRONG = [
  { value: "0", label: "costs nothing" },
  { value: "25", label: "costs a quarter of a mark" },
  { value: "33", label: "costs a third of a mark" },
  { value: "50", label: "costs half a mark" },
  { value: "100", label: "costs one mark" },
];
const SEVERAL = [
  { value: "all", label: "only for all of them" },
  { value: "share", label: "for each of them" },
] as const;
const RESULTS = [
  { value: "visible", label: "the open tests" },
  { value: "all", label: "all tests" },
  { value: "none", label: "no tests" },
] as const;
const RESULT_NOTES: Record<PaperInput["exerciseResults"], string> = {
  visible: "The hidden ones count at the end.",
  all: "Also how many of the hidden ones pass, but not what they check.",
  none: "The student sees what the own code gives, and nothing about right or wrong.",
};

/** The whole settings page: sentences, and what can be changed is a word. */
export function RulesForm({
  form,
  sources,
  network,
  onChange,
}: {
  form: TestForm;
  sources: Sources;
  /** Where the teacher is now. */
  network: string | null;
  onChange: (changes: Partial<TestForm>) => void;
}) {
  const { opensAt, closesAt, minutes, paper } = form;
  const { parts, watch } = paper;
  const setPaper = (changes: Partial<PaperInput>) =>
    onChange({ paper: { ...paper, ...changes } });
  const setWatch = (changes: Partial<PaperInput["watch"]>) =>
    setPaper({ watch: { ...watch, ...changes } });

  const kinds = new Set(
    allItems(paper).map((item) =>
      item.exercise ? "EXERCISE" : sources[sourceOf(item)]?.kind,
    ),
  );
  const hasChoices = kinds.has("SINGLE_CHOICE") || kinds.has("MULTIPLE_CHOICE");
  const minuses = new Set(parts.map(({ wrong = 0 }) => String(wrong)));
  const minus = minuses.size === 1 ? [...minuses][0]! : "mixed";

  const start = opensAt ?? new Date();
  const end = closesAt ?? start;
  const isOneDay = indiaDay(start) === indiaDay(end);
  const fullTimeUntil =
    minutes === null ? null : new Date(end.getTime() - minutes * MINUTE);
  const networkWords = watch.networks.join(", ");
  const isHere = network !== null && networkWords === network;

  return (
    <>
      <Section title="Time" className="mt-0">
        <Sentences>
          <Sentence
            note={
              isOneDay && (
                <SectionAction
                  onClick={() =>
                    onChange({
                      closesAt: atIndia(indiaDay(end, 1), indiaClock(end)),
                    })
                  }
                >
                  It closes on another day
                </SectionAction>
              )
            }
          >
            It opens on{" "}
            <PickMoment
              type="date"
              label="The day it opens"
              value={indiaDay(start)}
              onChange={(day) =>
                onChange(moveOpening(form, atIndia(day, indiaClock(start))))
              }
            >
              {fullDate(start)}
            </PickMoment>{" "}
            at{" "}
            <PickMoment
              type="time"
              label="The time it opens"
              value={indiaClock(start)}
              onChange={(time) =>
                onChange(moveOpening(form, atIndia(indiaDay(start), time)))
              }
            >
              {timeOfDay(start)}
            </PickMoment>{" "}
            and closes{" "}
            {!isOneDay && (
              <>
                on{" "}
                <PickMoment
                  type="date"
                  label="The day it closes"
                  min={indiaDay(start)}
                  value={indiaDay(end)}
                  onChange={(day) =>
                    onChange({ closesAt: atIndia(day, indiaClock(end)) })
                  }
                >
                  {fullDate(end)}
                </PickMoment>{" "}
              </>
            )}
            at{" "}
            <PickMoment
              type="time"
              label="The time it closes"
              value={indiaClock(end)}
              onChange={(time) => onChange({ closesAt: closeAt(form, time) })}
            >
              {timeOfDay(end)}
            </PickMoment>
          </Sentence>
          <Sentence
            note={
              fullTimeUntil === null
                ? "Whoever starts later has less time."
                : fullTimeUntil > start
                  ? `Whoever starts after ${timeOfDay(fullTimeUntil)} has less.`
                  : "Everybody has to start at once to have all of it."
            }
          >
            Everybody has{" "}
            <PickNumber
              label="Time for everybody"
              unit="minutes"
              value={minutes}
              usual={USUAL_MINUTES}
              max={PAPER_LIMITS.minutes}
              none="until it closes"
              onChange={(next) => onChange({ minutes: next })}
            />
            {minutes !== null && " from the moment they start."}
          </Sentence>
        </Sentences>
      </Section>

      <Section title="Questions">
        <Sentences>
          <Sentence
            note={
              paper.shuffleQuestions
                ? paper.shuffleOptions
                  ? "The options too. Neighbours cannot compare numbers."
                  : "Neighbours cannot compare numbers."
                : "Neighbours see the same question at the same time."
            }
          >
            Everybody gets the questions{" "}
            <Pick
              label="Order of the questions"
              value={
                !paper.shuffleQuestions
                  ? "none"
                  : paper.shuffleOptions
                    ? "all"
                    : "questions"
              }
              choices={ORDERS}
              onChange={(order) =>
                setPaper({
                  shuffleQuestions: order !== "none",
                  shuffleOptions: order === "all",
                })
              }
            />
          </Sentence>
          {hasChoices && (
            <Sentence note={minus !== "0" && "An empty answer costs nothing."}>
              A wrong choice{" "}
              <Pick
                label="A wrong choice"
                value={minus}
                choices={[
                  ...WRONG,
                  ...(WRONG.some(({ value }) => value === minus)
                    ? []
                    : [
                        {
                          value: minus,
                          label:
                            minus === "mixed"
                              ? "depends on the part"
                              : `costs ${Number(minus) / 100} marks`,
                        },
                      ]),
                ]}
                onChange={(value) =>
                  value !== "mixed" &&
                  setPaper({
                    parts: parts.map((part) => ({
                      ...part,
                      wrong: Number(value) || undefined,
                    })),
                  })
                }
              />
            </Sentence>
          )}
          {kinds.has("MULTIPLE_CHOICE") && (
            <Sentence
              note={
                paper.severalRight === "share" &&
                "A wrong one takes away as much as a right one gives, but never more than that."
              }
            >
              Where several options are right, marks are given{" "}
              <Pick
                label="Marks for several right options"
                value={paper.severalRight}
                choices={SEVERAL}
                onChange={(severalRight) => setPaper({ severalRight })}
              />
            </Sentence>
          )}
          {kinds.has("EXERCISE") && (
            <Sentence note={RESULT_NOTES[paper.exerciseResults]}>
              “Run” shows the student{" "}
              <Pick
                label="What Run shows"
                value={paper.exerciseResults}
                choices={RESULTS}
                onChange={(exerciseResults) => setPaper({ exerciseResults })}
              />
            </Sentence>
          )}
          <Sentence note="The answers are a second step.">
            They see their marks when you release them.
          </Sentence>
        </Sentences>
      </Section>

      <Section title="In the room">
        <Sentences>
          <Sentence
            note={
              watch.leaving
                ? "You see how often and how long. Nobody sees what was opened there."
                : "Nothing is written down about it."
            }
          >
            Leaving the window{" "}
            <Pick
              label="Leaving the window"
              value={watch.leaving ? YES : NO}
              choices={[
                { value: YES, label: "is noted" },
                { value: NO, label: "is not noted" },
              ]}
              onChange={(value) => setWatch({ leaving: value === YES })}
            />
          </Sentence>
          <Sentence
            note={
              watch.noPaste
                ? "Copying by hand from a second screen is still possible."
                : "It is written down how many letters and in which question."
            }
          >
            Pasting{" "}
            <Pick
              label="Pasting"
              value={watch.noPaste ? YES : NO}
              choices={[
                { value: YES, label: "is blocked" },
                { value: NO, label: "is allowed" },
              ]}
              onChange={(value) => setWatch({ noPaste: value === YES })}
            />
          </Sentence>
          <Sentence
            note={
              watch.oneDevice
                ? "Another one waits until you let it in."
                : "It goes on where the student was, with the same time."
            }
          >
            Everybody writes on{" "}
            <Pick
              label="Devices"
              value={watch.oneDevice ? YES : NO}
              choices={[
                { value: YES, label: "one device" },
                { value: NO, label: "any device" },
              ]}
              onChange={(value) => setWatch({ oneDevice: value === YES })}
            />
          </Sentence>
          <Sentence
            note={
              watch.networks.length > 0
                ? `The one with the address ${networkWords}. Somebody there can still write for a friend. You see who is there.`
                : network
                  ? "To allow only the network of a lab, open this page in that lab."
                  : undefined
            }
          >
            It starts{" "}
            <Pick
              label="Network"
              value={
                watch.networks.length === 0 ? "any" : isHere ? "here" : "other"
              }
              choices={[
                { value: "any", label: "in any network" },
                ...(network
                  ? [
                      {
                        value: "here",
                        label: "only in the network you are in now",
                      },
                    ]
                  : []),
                ...(watch.networks.length > 0 && !isHere
                  ? [{ value: "other", label: "only in one network" }]
                  : []),
              ]}
              onChange={(value) =>
                value !== "other" &&
                setWatch({
                  networks: value === "here" && network ? [network] : [],
                })
              }
            />
          </Sentence>
          <Sentence
            note={
              watch.fullScreen &&
              "On an iPhone this is not possible, there it is left out."
            }
          >
            The test fills{" "}
            <Pick
              label="Whole screen"
              value={watch.fullScreen ? YES : NO}
              choices={[
                { value: YES, label: "the whole screen" },
                { value: NO, label: "the window as it is" },
              ]}
              onChange={(value) => setWatch({ fullScreen: value === YES })}
            />
          </Sentence>
        </Sentences>
        <p className="text-muted-foreground mt-6 flex items-start gap-2.5 text-[0.90625rem] leading-[1.45]">
          <Smartphone aria-hidden className="mt-0.5 size-4 shrink-0" />
          No website can stop a photo of the screen. You in the room do more
          than all of these together.
        </p>
      </Section>
    </>
  );
}
