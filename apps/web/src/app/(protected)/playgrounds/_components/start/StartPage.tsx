"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FolderOpen } from "lucide-react";

import { startsEmpty } from "@/lib/drafts/ahead";
import { nameOf, newDraftName } from "@/lib/drafts/place";
import { useFeatures } from "@/lib/use-feature";
import { api } from "@/trpc/react";
import { useIsMobile } from "@tutly/hooks";
import { LoadError } from "@tutly/ui/empty-state";
import { Button } from "@tutly/ui/button";
import { RowMark } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { cn } from "@tutly/utils";

import { DraftRows } from "./DraftRows";
import { hrefOf, KindLogo, kindsFor, PAGE } from "./kinds";
import { StartFrame, StartSkeleton } from "./StartSkeleton";

/** Ten below each other are a long way for a thumb. */
const ON_A_PHONE = 4;

const ROW =
  "hover:bg-soft rounded-item -mx-2.5 flex items-center gap-3 px-2.5 py-2 transition-colors duration-150 md:gap-3.5";

/** Drafts first, then a new one. Everything here opens with one tap. */
export default function StartPage() {
  const features = useFeatures();
  const hasDrafts = features.has("engagement.playgroundDrafts");
  const drafts = api.drafts.list.useQuery(undefined, { enabled: hasDrafts });
  const all = api.featureFlags.isEnabled.useQuery({ key: "sandbox_templates" });
  // Only decides the order, so an error does not stop anybody.
  const courses = api.courses.getAllCourses.useQuery(undefined, {
    staleTime: 60_000,
  });
  useEditorAhead();

  if (all.isError || drafts.isError) {
    const retry = () => {
      void all.refetch();
      if (hasDrafts) void drafts.refetch();
    };
    return (
      <StartFrame>
        <LoadError onRetry={retry} />
      </StartFrame>
    );
  }
  if (
    features.isPending ||
    all.isPending ||
    courses.isPending ||
    (hasDrafts && drafts.isPending)
  )
    return <StartSkeleton />;

  // The code of a deleted assignment is kept, but there is nowhere to open it.
  const own = (drafts.data ?? []).filter(
    ({ place, assignment }) => "template" in place || assignment,
  );
  return (
    <StartFrame>
      {own.length > 0 && <DraftRows drafts={own} />}
      <NewRows
        hasAll={all.data}
        courses={courses.data?.map(({ title }) => title) ?? []}
        hasDrafts={hasDrafts}
        isFirst={own.length === 0}
      />
    </StartFrame>
  );
}

function NewRows({
  hasAll,
  courses,
  hasDrafts,
  isFirst,
}: {
  hasAll: boolean;
  courses: string[];
  hasDrafts: boolean;
  isFirst: boolean;
}) {
  const [isAll, setAll] = useState(false);
  const kinds = kindsFor(courses).filter(
    ({ template }) => hasAll || template === PAGE,
  );
  const isLong = kinds.length > ON_A_PHONE && !isAll;
  return (
    <Section title="New" className={isFirst ? "mt-0" : undefined}>
      <ul className="grid gap-x-10 gap-y-1 md:grid-cols-2">
        {kinds.map(({ template, name, about }, index) => (
          <li
            key={template}
            className={cn(isLong && index >= ON_A_PHONE && "max-md:hidden")}
          >
            <NewRow
              template={template}
              name={name}
              about={about}
              hasDrafts={hasDrafts}
            />
          </li>
        ))}
        <li className="max-md:hidden">
          <Link href="/playgrounds/react" className={ROW}>
            <RowMark className="size-11">
              <FolderOpen />
            </RowMark>
            <span className="text-item">React project from this computer</span>
          </Link>
        </li>
      </ul>
      {isLong && (
        <Button
          variant="secondary"
          className="mt-3 w-full md:hidden"
          onClick={() => setAll(true)}
        >
          Show all {kinds.length}
        </Button>
      )}
    </Section>
  );
}

function NewRow({
  template,
  name,
  about,
  hasDrafts,
}: {
  template: string;
  name: string;
  about?: string;
  hasDrafts: boolean;
}) {
  // Every visit begins a new one, so that nothing older is written over.
  const [draft] = useState(newDraftName);
  const place = { template, name: hasDrafts ? draft : undefined };
  return (
    <Link
      href={hrefOf(place)}
      onClick={() => hasDrafts && startsEmpty(nameOf(place))}
      className={ROW}
    >
      <KindLogo template={template} />
      <span>
        <span className="text-item block">{name}</span>
        {about && (
          <span className="text-muted-foreground text-small block">
            {about}
          </span>
        )}
      </span>
    </Link>
  );
}

/** Fetches the editor while somebody still chooses. */
function useEditorAhead() {
  const isMobile = useIsMobile();
  useEffect(() => {
    if (isMobile) return;
    const timer = setTimeout(() => {
      void import("@monaco-editor/react")
        .then(({ loader }) => loader.init())
        // The editor asks again when it opens.
        .catch(() => undefined);
    }, 600);
    return () => clearTimeout(timer);
  }, [isMobile]);
}
