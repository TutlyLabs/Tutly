import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ClipboardList, X } from "lucide-react";

import { studentHref } from "@/app/(protected)/tutor/report/_components/hrefs";
import { classHref } from "@/components/learn/ClassRow";
import { SubjectLogo } from "@/components/learn/SubjectLogo";
import type { NavGroup } from "@/config/navigation";
import { findPages } from "@/config/pages";
import { profilePath } from "@/lib/profile-path";
import { capital, dayName } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { useDebounce, useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@tutly/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@tutly/ui/dialog";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { RowMark } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { classTitle } from "@tutly/utils/titles";

type Found = RouterOutputs["search"]["find"];

const NOTHING: Found = {
  courses: [],
  classes: [],
  assignments: [],
  people: [],
};
const PAGES_SHOWN = 4;
const MARK =
  "size-9 group-data-[selected=true]/item:bg-raised dark:bg-track dark:group-data-[selected=true]/item:bg-track";
/** One letter finds too much, one digit can be a class. */
const isEnough = (text: string) => text.length > 1 || /^\d$/.test(text);

interface SearchProps {
  menu: NavGroup[];
  /** The menu with what it leaves out for this person. */
  everything: NavGroup[];
  isStaff: boolean;
}

export function Search({
  open,
  onOpenChange,
  ...props
}: SearchProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <SearchWindow {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function SearchWindow({
  menu,
  everything,
  isStaff,
  onClose,
}: SearchProps & { onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const typed = text.trim();
  const query = useDebounce(typed, 250);
  const { data, isError, isFetching, refetch } = api.search.find.useQuery(
    { query },
    { enabled: isEnough(query), placeholderData: (before) => before },
  );
  const found = isEnough(typed) ? data : undefined;
  const isWaiting = isEnough(typed) && (typed !== query || isFetching);
  const isPhone = useIsMobile();
  const again = api.search.toFindAgain.useQuery();
  const start = typed ? undefined : again.data;
  const hasStart =
    !!start && start.classes.length + start.assignments.length > 0;
  // The menu stands beside the window, except on a phone.
  const showsMenu = isPhone || (!hasStart && !again.isLoading);
  const pages = typed
    ? findPages(everything, typed).slice(0, PAGES_SHOWN)
    : showsMenu
      ? findPages(menu)
      : [];
  const isEmpty =
    pages.length === 0 &&
    !hasStart &&
    (!found || Object.values(found).every((rows) => rows.length === 0));
  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <Command
      shouldFilter={false}
      loop
      className="**:data-[slot=command-input-wrapper]:border-line **:data-[slot=command-input-wrapper]:h-14 **:data-[slot=command-input-wrapper]:gap-3 **:data-[slot=command-input-wrapper]:pr-14 **:data-[slot=command-input-wrapper]:pl-4.5"
    >
      <CommandInput
        value={text}
        onValueChange={setText}
        maxLength={100}
        placeholder={isStaff ? "Student, class or page" : "Class, work or page"}
        // Below 16 px a phone zooms in.
        className="h-14 text-base"
      />
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="text-muted-foreground hover:text-foreground absolute top-1.5 right-1.5 grid size-11 cursor-pointer place-items-center rounded-full hover:bg-(--ghost-hover)"
      >
        <X className="size-4.75" aria-hidden />
      </button>
      <CommandList className="max-h-[min(30rem,62dvh)] p-2">
        {start && (
          <Things
            found={{ ...NOTHING, ...start }}
            titles={{ classes: "Opened last", assignments: "To hand in" }}
            onOpen={go}
          />
        )}
        <Group title="Pages">
          {pages.map(({ title, url, icon: Icon }) => (
            <Item
              key={url}
              href={url}
              onOpen={go}
              lead={
                <RowMark className={MARK}>
                  <Icon />
                </RowMark>
              }
              title={title}
            />
          ))}
        </Group>
        {found && <Things found={found} onOpen={go} />}
        {isEmpty && (isWaiting || !typed) && !isError && <Waiting />}
        {isEmpty && typed && !isWaiting && !isError && (
          <p className="text-muted-foreground px-4 py-10 text-center">
            <b className="text-foreground text-item block">
              Nothing found for “{typed}”
            </b>
            {isStaff
              ? "Try the number of a class, or a name or roll number."
              : "Try the number of a class, or fewer letters."}
          </p>
        )}
        {isError && isEnough(typed) && (
          <div className="text-muted-foreground flex flex-wrap items-center justify-center gap-3 px-4 py-8">
            <p>The search does not answer.</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refetch()}
            >
              Try again
            </Button>
          </div>
        )}
      </CommandList>
    </Command>
  );
}

function Things({
  found: { courses, classes, assignments, people },
  titles = { classes: "Classes", assignments: "Assignments" },
  onOpen,
}: {
  found: Found;
  titles?: { classes: string; assignments: string };
  onOpen: (href: string) => void;
}) {
  const inCourses = new Set(
    [...classes, ...assignments].map(({ courseTitle }) => courseTitle),
  );
  const isMixed = inCourses.size > 1;
  return (
    <>
      <Group title="People">
        {people.map(({ person, courseId }) => (
          <Item
            key={person.id}
            href={
              courseId
                ? studentHref(courseId, person.username)
                : profilePath(person.username)
            }
            onOpen={onOpen}
            lead={
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={36}
              />
            }
            title={person.name}
            facts={[person.username, !courseId && "Mentor"]}
          />
        ))}
      </Group>
      <Group title="Courses">
        {courses.map(({ id, title }) => (
          <Item
            key={id}
            href={`/courses/detail?id=${id}`}
            onOpen={onOpen}
            lead={<SubjectLogo course={title} size={36} />}
            title={title}
          />
        ))}
      </Group>
      <Group title={titles.classes}>
        {classes.map(({ id, title, number, heldAt, courseId, courseTitle }) => (
          <Item
            key={id}
            href={classHref(courseId, id)}
            onOpen={onOpen}
            lead={
              <RowMark className={MARK}>{number ?? <CalendarDays />}</RowMark>
            }
            title={classTitle(title)}
            facts={[capital(dayName(heldAt)), isMixed && courseTitle]}
          />
        ))}
      </Group>
      <Group title={titles.assignments}>
        {assignments.map(({ id, title, classNumber, courseTitle }) => (
          <Item
            key={id}
            href={`/assignments/detail?id=${id}`}
            onOpen={onOpen}
            lead={
              <RowMark className={MARK}>
                <ClipboardList />
              </RowMark>
            }
            title={title}
            facts={[
              classNumber !== null && `Class ${classNumber}`,
              isMixed && courseTitle,
            ]}
          />
        ))}
      </Group>
    </>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode[];
}) {
  if (children.length === 0) return null;
  return (
    <CommandGroup
      heading={title}
      className="p-0 not-first:mt-2 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:text-[0.8125rem] [&_[cmdk-group-heading]]:font-normal"
    >
      {children}
    </CommandGroup>
  );
}

function Item({
  href,
  onOpen,
  lead,
  title,
  facts,
}: {
  href: string;
  onOpen: (href: string) => void;
  lead: React.ReactNode;
  title: string;
  facts?: React.ReactNode[];
}) {
  return (
    <CommandItem
      value={href}
      onSelect={() => onOpen(href)}
      className="group/item cursor-pointer gap-3 rounded-xl px-2.5 py-2"
    >
      {lead}
      <span className="min-w-0 flex-1">
        <span className="text-item line-clamp-2 break-words">{title}</span>
        {facts && (
          <Parts className="text-muted-foreground text-small">{facts}</Parts>
        )}
      </span>
    </CommandItem>
  );
}

const Waiting = () => (
  <div role="status" className="grid gap-3 px-2.5 py-3">
    <span className="sr-only">Searching</span>
    {[0, 1, 2].map((row) => (
      <div key={row} className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-full" />
        <Skeleton className="h-4 w-48 rounded-full" />
      </div>
    ))}
  </div>
);
