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
import { RowMark } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import { DraftRows } from "./DraftRows";
import { hrefOf, KindLogo, KINDS, PAGE } from "./kinds";
import { StartFrame, StartSkeleton } from "./StartSkeleton";

const ROW =
  "hover:bg-soft rounded-item -mx-2.5 flex items-center gap-3 px-2.5 py-2 transition-colors duration-150 md:gap-3.5";

/** Drafts first, then a new one. Everything here opens with one tap. */
export default function StartPage() {
  const features = useFeatures();
  const hasDrafts = features.has("engagement.playgroundDrafts");
  const drafts = api.drafts.list.useQuery(undefined, { enabled: hasDrafts });
  const all = api.featureFlags.isEnabled.useQuery({ key: "sandbox_templates" });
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
  if (features.isPending || all.isPending || (hasDrafts && drafts.isPending))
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
        hasDrafts={hasDrafts}
        isFirst={own.length === 0}
      />
    </StartFrame>
  );
}

function NewRows({
  hasAll,
  hasDrafts,
  isFirst,
}: {
  hasAll: boolean;
  hasDrafts: boolean;
  isFirst: boolean;
}) {
  const kinds = hasAll
    ? KINDS
    : KINDS.filter(({ template }) => template === PAGE);
  return (
    <Section title="New" className={isFirst ? "mt-0" : undefined}>
      <ul className="grid gap-x-10 gap-y-1 md:grid-cols-2">
        {kinds.map(({ template, name }) => (
          <li key={template}>
            <NewRow template={template} name={name} hasDrafts={hasDrafts} />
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
    </Section>
  );
}

function NewRow({
  template,
  name,
  hasDrafts,
}: {
  template: string;
  name: string;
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
      <span className="text-item">{name}</span>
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
