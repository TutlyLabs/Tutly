"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";

import { studentHref } from "@/app/(protected)/tutor/report/_components/hrefs";
import { MessageButton } from "@/components/learn/MessageButton";
import { SearchBox } from "@/components/teach/SearchBox";
import { dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { cn } from "@tutly/utils";

import { TableSkeleton } from "../list/ListSkeleton";

const FIRST = 3;
const PAGE_ROWS = 25;

/** Who has not handed in: the first few, or everybody with a search. */
export function MissingPeople({
  workId,
  courseId,
  count,
}: {
  workId: string;
  courseId: string;
  count: number;
}) {
  const [all, setAll] = useState(false);
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const [paged, setPaged] = useState({ search, page: 1 });
  const { data, isError, isPlaceholderData, refetch } =
    api.staffWork.missing.useQuery(
      {
        assignmentId: workId,
        limit: all ? PAGE_ROWS : FIRST,
        page: all && paged.search === search ? paged.page : 1,
        search: (all && search) || undefined,
      },
      { enabled: count > 0, placeholderData: keepPreviousData },
    );
  if (count <= 0)
    return (
      <Section title="Not handed in">
        <p className="text-muted-foreground">Everybody has handed in.</p>
      </Section>
    );
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} className="mt-9" />
    ) : (
      <div className="mt-9">
        <TableSkeleton />
      </div>
    );
  return (
    <Section
      title="Not handed in"
      aside={
        count > FIRST && (
          <SectionAction aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `All ${count}`}
          </SectionAction>
        )
      }
    >
      {all && (
        <SearchBox
          label="Name or roll number"
          value={text}
          onChange={setText}
          className="mb-1.5 md:w-72"
        />
      )}
      {data.items.length === 0 && (
        <p className="text-muted-foreground py-6">
          Nobody here is called “{search}”.
        </p>
      )}
      <Rows className={cn(isPlaceholderData && "opacity-60")}>
        {data.items.map(({ person, startedAt }) => (
          <Row
            key={person.id}
            lead={
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={42}
              />
            }
            title={
              <Link
                href={studentHref(courseId, person.username)}
                className="underline-offset-4 hover:underline"
              >
                {person.name}
              </Link>
            }
            facts={[
              person.username,
              startedAt
                ? `Started, last change ${dayName(startedAt)}`
                : "Not started",
            ]}
          >
            <MessageButton userId={person.id} name={person.name} />
          </Row>
        ))}
      </Rows>
      {all && data.totalPages > 1 && (
        <Pagination
          className="mt-5"
          page={data.page}
          pageSize={PAGE_ROWS}
          total={data.total}
          onPageChange={(page) => setPaged({ search, page })}
        />
      )}
    </Section>
  );
}
