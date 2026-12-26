"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { Check, ChevronDown } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { Chosen, CHOSEN_GRID } from "@/components/teach/Chosen";
import { Tick } from "@/components/teach/Tick";
import { ALL_WORK, copyWorkHref } from "@/components/teach/work-links";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { groupCourses, type CourseGroup } from "@/lib/batches";
import { plural } from "@/lib/plural";
import { api, type RouterOutputs } from "@/trpc/react";
import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

import { ListSkeleton, TableSkeleton } from "../list/ListSkeleton";
import {
  copiesOf,
  isThere,
  suggestedClass,
  type Choice,
  type CopyItem,
  type CopyOptions,
} from "./choice";
import { keyOf, targetsOf, type Target } from "./targets";

type Course = RouterOutputs["staffWork"]["overview"]["courses"][number];
type Source = RouterOutputs["attachments"]["getCopySources"][number];

const FIRST = 10;
const FIRST_THERE = 4;
/** The server copies this many in one go. */
const MOST = 100;
const NO_CLASS = "none";

export function CopyAssignments({
  into,
  from,
  only,
}: {
  into: string[];
  from: string | null;
  only: string | null;
}) {
  const overview = api.staffWork.overview.useQuery();
  const sources = api.attachments.getCopySources.useQuery({
    intoCourseIds: into,
  });
  if (!overview.data || !sources.data)
    return overview.isError || sources.isError ? (
      <LoadError
        className="mx-auto max-w-[73.5rem]"
        onRetry={() => {
          void overview.refetch();
          void sources.refetch();
        }}
      />
    ) : (
      <ListSkeleton />
    );
  const running = overview.data.courses.filter(({ isOver }) => !isOver);
  return (
    <WithSources
      groups={groupCourses(running)}
      sources={sources.data}
      into={into}
      from={from}
      only={only}
    />
  );
}

function WithSources({
  groups,
  sources,
  into,
  from,
  only,
}: {
  groups: CourseGroup<Course>[];
  sources: Source[];
  into: string[];
  from: string | null;
  only: string | null;
}) {
  const router = useRouter();
  const batches =
    groups.find(({ courses }) => courses.some(({ id }) => id === into[0]))
      ?.courses ?? [];
  const labelOf = new Map(batches.map(({ id, label }) => [id, label]));
  const nameOf = ({ id, title }: Source) => labelOf.get(id) ?? title;
  // Another batch of the same course comes first, then the newest courses.
  const sorted = [
    ...sources.filter(({ id }) => labelOf.has(id)),
    ...sources.filter(({ id }) => !labelOf.has(id)),
  ];
  const source = sorted.find(({ id }) => id === from) ?? sorted[0];
  useHeading(
    source ? `Copy from ${nameOf(source)}` : "Copy",
    `${ALL_WORK}?course=${into[0]}`,
  );
  const options = api.attachments.getCopyOptions.useQuery(
    { fromCourseId: source?.id ?? "", intoCourseIds: into },
    { enabled: !!source, placeholderData: keepPreviousData },
  );
  if (!source)
    return (
      <EmptyPage
        thing="memo"
        title="Nothing to copy yet"
        className="mx-auto max-w-[73.5rem]"
      >
        None of your other courses has an assignment.
      </EmptyPage>
    );

  const near = sorted.slice(0, Math.max(2, labelOf.size));
  const tabs = near.includes(source) ? near : [...near.slice(0, -1), source];
  const rest = sorted.filter((one) => !tabs.includes(one));
  const open = (id: string, target = into) =>
    router.replace(copyWorkHref(target.join(","), id), { scroll: false });

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <div className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow
          label="Copy from"
          tabs={tabs.map((one) => ({
            name: one.id,
            label: nameOf(one),
            count: one.assignments,
          }))}
          value={source.id}
          onChange={(id) => open(id)}
        />
        {rest.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" className="max-md:w-full">
                Other courses
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="max-h-[min(26rem,70dvh)] max-w-[min(26rem,calc(100vw-2rem))] overflow-y-auto"
            >
              {rest.map(({ id, title, assignments }) => (
                <DropdownMenuItem key={id} onSelect={() => open(id)}>
                  <span className="min-w-0">
                    <span className="block truncate">{title}</span>
                    <span className="text-muted-foreground block text-[0.8125rem]">
                      {plural(assignments, "assignment")}
                    </span>
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {options.data ? (
        <Choose
          key={`${options.data.from.id} ${keyOf(options.data.into.map(({ id }) => id))}`}
          options={options.data}
          isStale={options.isPlaceholderData}
          fromName={nameOf(source)}
          isBatch={labelOf.has(source.id)}
          only={only}
          targets={targetsOf(groups, source.id)}
          onTarget={(target) => open(source.id, target)}
        />
      ) : options.isError ? (
        <LoadError onRetry={() => void options.refetch()} />
      ) : (
        <TableSkeleton />
      )}
    </div>
  );
}

function Choose({
  options,
  isStale,
  fromName,
  isBatch,
  only,
  targets,
  onTarget,
}: {
  options: CopyOptions;
  isStale: boolean;
  fromName: string;
  /** The other batch of the same course: everything is chosen at first. */
  isBatch: boolean;
  only: string | null;
  targets: Target[];
  onTarget: (courseIds: string[]) => void;
}) {
  const { assignments, into } = options;
  const { open, there } = useMemo(
    () => ({
      open: assignments.filter((item) => !isThere(item)),
      there: assignments.filter(isThere),
    }),
    [assignments],
  );
  const [chosen, setChosen] = useState<Choice>(() => {
    const first = open.some(({ id }) => id === only)
      ? open.filter(({ id }) => id === only)
      : isBatch
        ? open
        : [];
    return new Map<string, string | null>(
      first.map((item) => [item.id, suggestedClass(item)]),
    );
  });
  const [all, setAll] = useState(false);
  const [allThere, setAllThere] = useState(false);
  const isPhone = useIsMobile();
  const set = (id: string, classId: string | null | undefined) =>
    setChosen((before) => {
      const next = new Map(before);
      if (classId === undefined) next.delete(id);
      else next.set(id, classId);
      return next;
    });

  /** A class that was changed by hand stays. */
  const withAll = (before: Choice): Choice =>
    new Map<string, string | null>(
      open.map((item) => [
        item.id,
        before.get(item.id) ?? suggestedClass(item),
      ]),
    );

  const ids = into.map(({ id }) => id);
  const label =
    targets.find((target) => keyOf(target.courseIds) === keyOf(ids))?.label ??
    into.map(({ title }) => title).join(", ");
  const place =
    targets.length > 1 ? (
      <IntoSelect value={keyOf(ids)} targets={targets} onTarget={onTarget} />
    ) : (
      label
    );
  const isAll = open.length > 0 && open.every(({ id }) => chosen.has(id));
  // One that is chosen from the start must be in sight.
  const sorted = only
    ? [...open].sort((a, b) => Number(b.id === only) - Number(a.id === only))
    : open;
  return (
    <div
      className={cn(CHOSEN_GRID, isStale && "pointer-events-none opacity-60")}
    >
      <div className="min-w-0">
        {/* The panel is only there on a phone once something is chosen. */}
        {isPhone && targets.length > 1 && (
          <div className="mb-5">
            <Facts items={[{ name: "Into", value: place }]} />
          </div>
        )}
        <Section
          title={into.length > 1 ? "Not there yet" : `Not in ${label} yet`}
          className="mt-0"
          aside={
            open.length > 0 && (
              <SectionAction
                onClick={() => setChosen(isAll ? new Map() : withAll(chosen))}
              >
                {isAll ? "Choose none" : "Choose all"}
              </SectionAction>
            )
          }
        >
          {open.length === 0 ? (
            <p className="text-muted-foreground py-3">
              Everything from {fromName} is there.
            </p>
          ) : (
            <Rows>
              {sorted.slice(0, all ? undefined : FIRST).map((item) => (
                <OpenRow
                  key={item.id}
                  item={item}
                  classes={into[0]?.classes ?? []}
                  value={chosen.get(item.id)}
                  onChange={(classId) => set(item.id, classId)}
                />
              ))}
            </Rows>
          )}
          {!all && open.length > FIRST && (
            <ShowAll count={open.length} onClick={() => setAll(true)} />
          )}
        </Section>
        {there.length > 0 && (
          <Section title="Already there">
            <Rows>
              {there
                .slice(0, allThere ? undefined : FIRST_THERE)
                .map((item) => (
                  <ThereRow key={item.id} item={item} />
                ))}
            </Rows>
            {!allThere && there.length > FIRST_THERE && (
              <ShowAll count={there.length} onClick={() => setAllThere(true)} />
            )}
          </Section>
        )}
      </div>
      <Summary
        options={options}
        chosen={chosen}
        fromName={fromName}
        label={label}
        place={isPhone ? label : place}
      />
    </div>
  );
}

function IntoSelect({
  value,
  targets,
  onTarget,
}: {
  value: string;
  targets: Target[];
  onTarget: (courseIds: string[]) => void;
}) {
  return (
    <Select value={value} onValueChange={(key) => onTarget(key.split(" "))}>
      <SelectTrigger
        aria-label="Copy into"
        className="h-auto max-w-44 gap-1 border-0 bg-transparent p-0 font-semibold shadow-none data-[size=default]:h-auto dark:bg-transparent"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {targets.map((target) => (
          <SelectItem
            key={keyOf(target.courseIds)}
            value={keyOf(target.courseIds)}
          >
            {target.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const ShowAll = ({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) => (
  <Button variant="secondary" className="mt-3.5 w-full" onClick={onClick}>
    Show all {count}
  </Button>
);

const factsOf = ({ tests, hasStarterCode, submissionMode }: CopyItem) =>
  submissionMode === "EXTERNAL_LINK"
    ? ["Handed in as a link"]
    : [tests > 0 && plural(tests, "test"), hasStarterCode && "Starter code"];

const classWords = (cls: { title: string; number: number | null }) =>
  cls.number === null ? classTitle(cls.title) : `Class ${cls.number}`;

function OpenRow({
  item,
  classes,
  value,
  onChange,
}: {
  item: CopyItem;
  classes: CopyOptions["into"][number]["classes"];
  /** The class, `null` for none, nothing while it is not chosen. */
  value: string | null | undefined;
  onChange: (classId: string | null | undefined) => void;
}) {
  const suggested = suggestedClass(item);
  const classId = value === undefined ? suggested : value;
  const current = classes.find(({ id }) => id === classId);
  return (
    <li data-slot="row" className="flex items-center gap-3 md:gap-3.5">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg py-3.25 md:gap-3.5">
        <Tick
          checked={value !== undefined}
          onChange={(on) => onChange(on ? suggested : undefined)}
        />
        <span className="min-w-0">
          <span className="text-item block md:truncate">{item.title}</span>
          <Parts className="text-muted-foreground text-small">
            {factsOf(item)}
          </Parts>
        </span>
      </label>
      {classes.length > 0 && (
        <Select
          value={classId ?? NO_CLASS}
          onValueChange={(id) => onChange(id === NO_CLASS ? null : id)}
        >
          <SelectTrigger
            size="sm"
            aria-label={`Class for ${item.title}`}
            className="bg-soft dark:bg-soft w-auto max-w-40 shrink-0 rounded-full border-transparent px-3.5 font-semibold"
          >
            <SelectValue>
              {current ? classWords(current) : "Choose a class"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="end" className="max-h-80">
            <SelectItem value={NO_CLASS}>Without a class</SelectItem>
            {[...classes].reverse().map((cls) => (
              <SelectItem key={cls.id} value={cls.id}>
                {classWords(cls)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </li>
  );
}

function ThereRow({ item }: { item: CopyItem }) {
  const { alreadyThere } = item.into[0]!;
  return (
    <li
      data-slot="row"
      className="text-muted-foreground flex items-center gap-3 py-3.25 md:gap-3.5"
    >
      <span className="grid size-10 shrink-0 place-items-center">
        <span className="bg-soft grid size-6 place-items-center rounded-full">
          <Check className="size-3.5 stroke-3" aria-hidden />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-item md:truncate">{item.title}</p>
        <Parts className="text-small">{factsOf(item)}</Parts>
      </div>
      {alreadyThere?.class && (
        <span className="text-small shrink-0">
          {classWords(alreadyThere.class)}
        </span>
      )}
    </li>
  );
}

function Summary({
  options,
  chosen,
  fromName,
  label,
  place,
}: {
  options: CopyOptions;
  chosen: Choice;
  fromName: string;
  label: string;
  /** The course the copies go to, or the choice of one. */
  place: React.ReactNode;
}) {
  const router = useRouter();
  const utils = api.useUtils();
  const keys = useIdempotencyKey();
  const copy = api.attachments.copyAssignments.useMutation();
  const { from, into } = options;
  const copies = copiesOf(options, chosen);
  const withoutClass = [...chosen.values()].filter((id) => id === null).length;
  const many = chosen.size > MOST;

  const reload = () => {
    void utils.staffWork.invalidate();
    void utils.attachments.invalidate();
  };
  const start = async () => {
    const payload = { fromCourseId: from.id, into: copies };
    const input = { ...payload, idempotencyKey: keys.keyFor(payload) };
    try {
      const count = new Set(
        (await copy.mutateAsync(input)).copies.map(({ sourceId }) => sourceId),
      ).size;
      const undo = async () => {
        try {
          await utils.client.attachments.undoCopyAssignments.mutate(input);
          toast.done(count === 1 ? "The copy is gone" : "The copies are gone");
          reload();
        } catch (error) {
          toast.failed("take the copies back", error);
        }
      };
      const there = into.length > 1 ? label.toLowerCase() : label;
      toast.done(
        `${count === 1 ? "1 assignment is" : `${count} assignments are`} in ${there} now`,
        { detail: count === 1 ? "Students see it" : "Students see them", undo },
      );
      reload();
      router.push(`${ALL_WORK}?course=${into[0]!.id}`);
    } catch (error) {
      toast.failed("copy the assignments", error);
    }
  };

  const facts = [
    { name: "From", value: fromName },
    { name: "Into", value: place },
    ...(withoutClass > 0
      ? [{ name: "Without a class", value: withoutClass }]
      : []),
  ];
  return (
    <Chosen count={chosen.size} nothing="Choose assignments" action="Copy">
      <Facts items={facts} />
      <Button
        className="mt-3 w-full"
        disabled={copies.length === 0 || many || copy.isPending}
        onClick={() => void start()}
      >
        {copy.isPending
          ? "Copying"
          : chosen.size > 0
            ? `Copy ${chosen.size}`
            : "Copy"}
      </Button>
      <p className="text-muted-foreground text-small mt-3 text-center text-balance">
        {many
          ? `At most ${MOST} at once.`
          : `Text, starter code and tests come along. Hand-ins and marks stay where they are. Students see the copies at once.`}
      </p>
    </Chosen>
  );
}
