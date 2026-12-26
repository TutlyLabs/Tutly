"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";

import { placeHref, PlaceMark, placeWords } from "@/components/saved/place";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { SearchBox } from "@/components/teach/SearchBox";
import { clickedSecond } from "@/components/tiptap-node/video-time-node/video-time-node-extension";
import { noteText } from "@/lib/note-text";
import { dayName } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";

const ContentPreview = dynamic(() => import("@/components/ContentPreview"), {
  loading: () => <Skeleton className="h-24 rounded-xl" />,
});

type List = RouterOutputs["notes"]["listNotes"];
type Note = List["items"][number];

const PAGE_ROWS = 25;

/** All notes of the reader, to read before a test without opening classes. */
export function OwnNotes() {
  const [text, setText] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const search = useDebounce(text.trim(), 300);
  const filter = JSON.stringify([search, tags]);
  const [paged, setPaged] = useState({ filter, page: 1 });
  const { data, isError, isPlaceholderData, refetch } =
    api.notes.listNotes.useQuery(
      {
        search: search || undefined,
        tags,
        page: paged.filter === filter ? paged.page : 1,
        limit: PAGE_ROWS,
      },
      { placeholderData: keepPreviousData },
    );
  const isFiltered = search !== "" || tags.length > 0;

  if (!data) {
    return (
      <Page>
        {isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <NotesSkeleton />
        )}
      </Page>
    );
  }
  if (data.total === 0 && !isFiltered && !isPlaceholderData) {
    return (
      <Page>
        <EmptyPage
          thing="memo"
          title="No notes yet"
          action={
            <Button asChild>
              <Link href="/courses">Open a class</Link>
            </Button>
          }
        >
          Write beside a class while you watch. Everything you wrote stands here
          then, ready for the next test.
        </EmptyPage>
      </Page>
    );
  }
  const isMixed =
    new Set(data.items.map(({ place }) => place?.course.id)).size > 1;
  return (
    <Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          <SearchBox
            label="Search in your notes"
            value={text}
            onChange={setText}
            className="mb-1.5 md:w-80"
          />
          {data.tags.length > 0 && (
            <Tags
              tags={data.tags}
              chosen={tags}
              onChange={setTags}
              className="mt-3 mb-2 lg:hidden"
            />
          )}
          {data.items.length === 0 && (
            <p className="text-muted-foreground py-6">
              {search
                ? `Nothing about “${search}” in your notes.`
                : "No note has all of these tags."}
            </p>
          )}
          <Rows className={cn(isPlaceholderData && "opacity-60")}>
            {data.items.map((note) => (
              <NoteRow key={note.id} note={note} showsCourse={isMixed} />
            ))}
          </Rows>
          {data.totalPages > 1 && (
            <Pagination
              className="mt-5"
              page={data.page}
              pageSize={PAGE_ROWS}
              total={data.total}
              onPageChange={(page) => setPaged({ filter, page })}
            />
          )}
        </div>
        {data.tags.length > 0 && (
          <aside className="max-lg:hidden">
            <Panel title="Tags">
              <Tags tags={data.tags} chosen={tags} onChange={setTags} />
            </Panel>
          </aside>
        )}
      </div>
    </Page>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto max-w-[73.5rem]">
    <PhoneTitle>Notes</PhoneTitle>
    {children}
  </div>
);

function Tags({
  tags,
  chosen,
  onChange,
  className,
}: {
  tags: string[];
  chosen: string[];
  onChange: (tags: string[]) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {tags.map((tag) => {
        const isChosen = chosen.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            aria-pressed={isChosen}
            onClick={() =>
              onChange(
                isChosen
                  ? chosen.filter((one) => one !== tag)
                  : [...chosen, tag],
              )
            }
            className={cn(
              "max-w-full cursor-pointer truncate rounded-full px-3 py-1.5 text-[0.84375rem] font-medium",
              isChosen
                ? "bg-primary text-primary-foreground"
                : "bg-track hover:text-foreground text-muted-foreground",
            )}
          >
            {tag}
          </button>
        );
      })}
    </div>
  );
}

/** Opens in place: reading is what people come here for. */
function NoteRow({ note, showsCourse }: { note: Note; showsCourse: boolean }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const { place, tags, updatedAt } = note;
  const title = placeWords(note);
  const href = placeHref(note, "notes");
  const text = noteText(note);
  return (
    <li className="flex gap-3 py-3.75 md:gap-3.5">
      <PlaceMark {...note} />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="group flex w-full cursor-pointer items-start gap-3 rounded-lg text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="text-item block truncate underline-offset-4 group-hover:underline">
              {title}
            </span>
            <Parts className="text-muted-foreground text-small">
              {showsCourse && place?.course.title}
              {`Changed ${dayName(updatedAt)}`}
            </Parts>
            {!isOpen && text && (
              <span className="mt-1.5 line-clamp-2 text-[0.9375rem]">
                {text}
              </span>
            )}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "text-muted-foreground mt-2.5 size-4.5 shrink-0 transition-transform duration-150",
              isOpen && "rotate-180",
            )}
          />
        </button>
        {isOpen && (
          <div className="mt-2">
            <div
              onClick={(event) => {
                const second = clickedSecond(event.target);
                if (second !== null && href)
                  router.push(`${href}&at=${second}`);
              }}
            >
              <ContentPreview
                plain
                content={note.description ?? ""}
                jsonContent={note.descriptionJson}
              />
            </div>
            {href && (
              <Button asChild variant="secondary" size="sm" className="mt-3">
                <Link href={href}>
                  {note.category === "CLASS" ? "Open the class" : "Open it"}
                </Link>
              </Button>
            )}
          </div>
        )}
        {tags.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span
                key={tag}
                className="bg-soft text-muted-foreground rounded-chip px-2 py-0.5 text-[0.8125rem] font-medium"
              >
                {tag}
              </span>
            ))}
          </p>
        )}
      </div>
    </li>
  );
}

export const NotesSkeleton = () => (
  <div aria-busy className="flex flex-col gap-5">
    <Skeleton className="h-10.5 rounded-full md:w-80" />
    {[0, 1, 2, 3].map((row) => (
      <div key={row} className="flex gap-3.5">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1">
          <Skeleton className="h-4 w-2/5 rounded-full" />
          <Skeleton className="mt-2.5 h-3.5 w-4/5 rounded-full" />
        </div>
      </div>
    ))}
  </div>
);
