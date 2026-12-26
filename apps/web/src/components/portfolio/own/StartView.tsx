"use client";

import { Link2, PenLine, UserRound } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";

import type { Page } from "../types";
import type { Editor, Step } from "./next-steps";
import type { HandIn } from "./WorkDialog";
import { Head } from "../Head";
import { LiveHandIn } from "../LiveShot";
import { nextSteps } from "./next-steps";
import { factsOf, HandInTile, useAddHandIn } from "./WorkDialog";

const ICONS: Record<Step["icon"], React.ReactNode> = {
  person: <UserRound />,
  pen: <PenLine />,
  link: <Link2 />,
};

export function Steps({
  steps,
  onEdit,
}: {
  steps: Step[];
  onEdit: (editor: Editor) => void;
}) {
  return (
    <Rows>
      {steps.map(({ editor, icon, title, text, action }) => (
        <Row
          key={title}
          lead={<RowMark>{ICONS[icon]}</RowMark>}
          title={title}
          facts={text}
        >
          <Button variant="secondary" onClick={() => onEdit(editor)}>
            {action}
            <span className="sr-only">: {title}</span>
          </Button>
        </Row>
      ))}
    </Rows>
  );
}

/** Three things the student has made already. One tap and there is a page. */
function Suggestions({ handIns }: { handIns: HandIn[] }) {
  const add = useAddHandIn();
  const show = (handIn: HandIn) =>
    add.mutate({ source: { submissionId: handIn.submissionId } });
  // Three pictures or none: an empty frame beside a picture says nothing.
  if (handIns.every(({ isPage }) => isPage))
    return (
      <ul className="mt-4 flex snap-x gap-5 overflow-x-auto max-md:-mr-4 max-md:pr-4 md:grid md:grid-cols-3">
        {handIns.map((handIn) => (
          <li
            key={handIn.submissionId}
            className="shrink-0 snap-start max-md:w-68"
          >
            <span className="bg-track rounded-item relative block aspect-16/10 overflow-hidden shadow-[0_0_0_1px_var(--line)]">
              <LiveHandIn submissionId={handIn.submissionId} />
            </span>
            <h3 className="text-item mt-3 truncate">{handIn.title}</h3>
            <p className="text-muted-foreground text-small truncate">
              {factsOf(handIn)}
            </p>
            <Button
              variant="secondary"
              className="mt-3 w-full"
              disabled={add.isPending}
              onClick={() => show(handIn)}
            >
              Show this
            </Button>
          </li>
        ))}
      </ul>
    );
  return (
    <Rows className="mt-2">
      {handIns.map((handIn) => (
        <Row
          key={handIn.submissionId}
          lead={<HandInTile handIn={handIn} />}
          title={handIn.title}
          facts={factsOf(handIn)}
        >
          <Button
            variant="secondary"
            disabled={add.isPending}
            onClick={() => show(handIn)}
          >
            Show this
          </Button>
        </Row>
      ))}
    </Rows>
  );
}

const SUGGESTIONS = 3;

/** The best first: with proof, and among those the newest. */
export const suggest = (handIns: HandIn[]) =>
  handIns
    .filter(({ waitsFor }) => !waitsFor)
    .map((handIn, index) => ({
      handIn,
      rank:
        index -
        (handIn.testsPassed ? 100 : 0) -
        (handIn.reviewedAt ? 100 : 0) -
        (handIn.isPage ? 40 : 0),
    }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, SUGGESTIONS)
    .map(({ handIn }) => handIn);

/** Before anything is chosen. Tutly starts with what it knows already. */
export function StartView({
  page,
  handIns,
  aside,
  onEdit,
}: {
  page: Page;
  handIns: HandIn[];
  aside: React.ReactNode;
  onEdit: (editor: Editor) => void;
}) {
  const suggestions = suggest(handIns);
  return (
    <>
      <Head page={page} actions={<></>} />
      <div className="grid gap-x-10 gap-y-9 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div className="min-w-0">
          {suggestions.length > 0 ? (
            <Section
              title={
                suggestions.length > 1
                  ? "Which of these do you like most?"
                  : "Do you want to show this?"
              }
              aside={
                <SectionAction
                  className="whitespace-nowrap"
                  onClick={() => onEdit("work")}
                >
                  Something else
                </SectionAction>
              }
            >
              <p className="text-muted-foreground">
                It becomes the start of your page. You can change it any time.
              </p>
              <Suggestions handIns={suggestions} />
            </Section>
          ) : (
            <Section title="Work">
              <EmptyState
                thing="memo"
                title="Your first work shows here"
                action={
                  <Button variant="secondary" onClick={() => onEdit("work")}>
                    Add something
                  </Button>
                }
              >
                Hand in an assignment, or add a picture, a link or a text.
              </EmptyState>
            </Section>
          )}
          <Section title="About you">
            <Steps steps={nextSteps(page)} onEdit={onEdit} />
          </Section>
        </div>
        <aside className="lg:mt-9">{aside}</aside>
      </div>
    </>
  );
}
