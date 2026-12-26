"use client";

import { useState } from "react";
import Link from "next/link";
import { Ellipsis } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { loadAhead } from "@/lib/drafts/ahead";
import { nameOf } from "@/lib/drafts/place";
import { dayName, timeOfDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Row, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";

import { hrefOf, KindLogo, kindOf } from "./kinds";

export type SavedDraft = RouterOutputs["drafts"]["list"][number];

const LATEST = 3;

function linesOf({ place, title, assignment, savedAt, isShared }: SavedDraft) {
  const day = dayName(savedAt);
  const changed = `Changed ${day === "today" ? `today, ${timeOfDay(savedAt)}` : day}`;
  if (!("template" in place))
    return {
      name: assignment?.title ?? "Assignment",
      facts: [assignment?.course, changed],
    };
  const kind = kindOf(place.template).name;
  return {
    name: title ?? kind,
    facts: [title && kind, changed, isShared && "Shared"],
  };
}

/** The last three, so that nobody has to look for what they were doing. */
export function DraftRows({ drafts }: { drafts: SavedDraft[] }) {
  const [isAll, setAll] = useState(false);
  const shown = isAll ? drafts : drafts.slice(0, LATEST);
  return (
    <Section
      title="Your drafts"
      className="mt-0"
      aside={
        drafts.length > LATEST && (
          <SectionAction onClick={() => setAll(!isAll)} aria-expanded={isAll}>
            {isAll ? "Fewer" : `All ${drafts.length}`}
          </SectionAction>
        )
      }
    >
      <Rows>
        {shown.map((draft, index) => (
          <DraftRow key={draft.key} draft={draft} isLatest={index === 0} />
        ))}
      </Rows>
    </Section>
  );
}

function DraftRow({
  draft,
  isLatest,
}: {
  draft: SavedDraft;
  isLatest: boolean;
}) {
  const utils = api.useUtils();
  const { place, assignment } = draft;
  const { name, facts } = linesOf(draft);
  const href = hrefOf(place, assignment?.submissionMode);
  const remove = useRemove(draft, name);
  const load = () =>
    loadAhead(nameOf(place), () => utils.client.drafts.get.query({ place }));
  return (
    <Row
      className="relative"
      lead={
        "template" in place ? (
          <KindLogo template={place.template} />
        ) : (
          <SubjectLogo
            course={assignment?.course ?? name}
            className="max-md:!size-10"
          />
        )
      }
      title={
        <Link
          href={href}
          onPointerEnter={load}
          onFocus={load}
          className="underline-offset-4 after:absolute after:inset-0 hover:underline"
        >
          <span className="max-md:line-clamp-2 max-md:whitespace-normal">
            {name}
          </span>
        </Link>
      }
      facts={facts.filter(Boolean)}
    >
      {isLatest && (
        // The link of the row lies above it.
        <Button asChild>
          <span aria-hidden>Open</span>
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground relative z-10 -mr-2"
            aria-label={`More about ${name}`}
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => void remove()}>
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </Row>
  );
}

/** Deletes at once, because it can be brought back. */
function useRemove({ key, place }: SavedDraft, name: string) {
  const utils = api.useUtils();
  return async () => {
    const { drafts } = utils.client;
    try {
      const { draft } = await drafts.get.query({ place });
      await drafts.discard.mutate({ place });
      utils.drafts.list.setData(undefined, (list) =>
        list?.filter((other) => other.key !== key),
      );
      const undo = async () => {
        if (!draft) return;
        await drafts.save
          .mutate({ place, files: draft.files, basedOn: null })
          .catch((error: unknown) => toast.failed(`bring ${name} back`, error));
        await utils.drafts.list.invalidate();
      };
      toast.done(`${name} is deleted`, { undo });
    } catch (error) {
      toast.failed(`delete ${name}`, error);
    }
  };
}
