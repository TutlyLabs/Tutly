"use client";

import { useId } from "react";
import { Code, Flame, Medal, Trophy, type LucideIcon } from "lucide-react";

import { api, type RouterOutputs } from "@/trpc/react";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

type State = RouterOutputs["features"]["ofCourse"][number];

const WORDS: Record<
  State["feature"],
  { name: string; about: string; icon: LucideIcon }
> = {
  "engagement.league": {
    name: "League",
    about:
      "Points for work, and a new ranking every Monday. Marks stay as they are",
    icon: Trophy,
  },
  "engagement.streak": {
    name: "Streak",
    about: "Active days and a goal for the week, seen only by the student",
    icon: Flame,
  },
  "engagement.badges": {
    name: "Badges",
    about:
      "For real work, such as passing every test. Whoever earns one keeps it",
    icon: Medal,
  },
  "engagement.playgroundDrafts": {
    name: "Saved playgrounds",
    about: "Code is saved while somebody writes, and can be shared by link",
    icon: Code,
  },
};

/** What the students of a course have. Quiet, because it is set once. */
export function CourseSwitches({ courseId }: { courseId: string }) {
  const id = useId();
  const utils = api.useUtils();
  const { data } = api.features.ofCourse.useQuery({ courseId });
  const { mutate, isPending, variables } = api.features.set.useMutation({
    onError: (error) => toast.failed("change this", error),
    onSettled: () =>
      Promise.all([
        utils.features.ofCourse.invalidate({ courseId }),
        utils.features.mine.invalidate(),
      ]),
  });
  // Nothing has been released to this college yet, or it is not their course.
  if (!data || data.length === 0) return null;
  return (
    <Section title="For your students">
      <Rows>
        {data.map(({ feature, isOn, isForCollege }) => {
          const { name, about, icon: Icon } = WORDS[feature];
          const isChanging = isPending && variables.feature === feature;
          return (
            <Row
              key={feature}
              lead={
                <RowMark>
                  <Icon aria-hidden />
                </RowMark>
              }
              title={<label htmlFor={`${id}-${feature}`}>{name}</label>}
              facts={isForCollege ? "On for the whole college" : about}
            >
              <Switch
                id={`${id}-${feature}`}
                checked={isChanging ? variables.on : isOn}
                disabled={isForCollege || isPending}
                onCheckedChange={(on) => mutate({ feature, courseId, on })}
              />
            </Row>
          );
        })}
      </Rows>
      <p className="text-muted-foreground text-small mt-3">
        Nothing is deleted when you switch something off.
      </p>
    </Section>
  );
}
