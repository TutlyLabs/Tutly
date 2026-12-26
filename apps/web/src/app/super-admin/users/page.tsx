"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";

import { SearchBox } from "@/components/teach/SearchBox";
import { UserLink } from "@/components/UserLink";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { TabRow } from "@tutly/ui/tab-row";

import { ListSkeleton } from "../_components/ListSkeleton";
import { collegeHref, ROLE, type Role } from "../_components/words";

const PAGE_ROWS = 25;
const LISTS = [
  { name: "all", label: "All" },
  { name: "ADMIN", label: "Admins" },
  { name: "INSTRUCTOR", label: "Instructors" },
  { name: "MENTOR", label: "Mentors" },
  { name: "STUDENT", label: "Students" },
] as const satisfies { name: Role | "all"; label: string }[];
type List = (typeof LISTS)[number]["name"];

export default function PeoplePage() {
  const orgId = useSearchParams().get("orgId") ?? undefined;
  const [list, setList] = useState<List>("all");
  const [text, setText] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounce(text.trim(), 300);
  const college = api.superAdmin.getOrganization.useQuery(
    { orgId: orgId ?? "" },
    { enabled: !!orgId },
  );
  const { data, isError, refetch } = api.superAdmin.listUsers.useQuery(
    {
      orgId,
      role: list === "all" ? undefined : list,
      search: search || undefined,
      page,
      limit: PAGE_ROWS,
    },
    { placeholderData: keepPreviousData },
  );
  return (
    <div className="mx-auto max-w-[73.5rem]">
      {college.data && (
        <p className="text-muted-foreground mb-4">
          Only from{" "}
          <Link
            href={collegeHref(college.data.id)}
            className="text-foreground font-medium underline-offset-4 hover:underline"
          >
            {college.data.name}
          </Link>
          .{" "}
          <Link
            href="/super-admin/users"
            onClick={() => setPage(1)}
            className="text-foreground font-medium underline-offset-4 hover:underline"
          >
            Show everybody
          </Link>
        </p>
      )}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow<List>
          label="Which people"
          tabs={LISTS}
          value={list}
          onChange={(name) => {
            setList(name);
            setPage(1);
          }}
        />
        <SearchBox
          label="Name, number or email"
          value={text}
          onChange={(value) => {
            setText(value);
            setPage(1);
          }}
          className="max-md:w-full md:w-64"
        />
      </div>
      {!data ? (
        isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <ListSkeleton />
        )
      ) : data.users.length === 0 ? (
        <p className="text-muted-foreground py-6">
          {search ? `Nobody here is called “${search}”.` : "Nobody here."}
        </p>
      ) : (
        <Rows>
          {data.users.map((user) => (
            <Row
              key={user.id}
              className="relative"
              lead={
                <PersonAvatar accountId={user.id} src={user.image} size={40} />
              }
              title={
                <UserLink
                  username={user.username}
                  className="after:absolute after:inset-0"
                >
                  {user.name}
                </UserLink>
              }
              facts={[
                user.username,
                ROLE[user.role],
                !orgId && (user.organization?.name ?? "No college"),
                (user.disabledAt ?? user.banned) && "Turned off",
              ].filter(Boolean)}
            >
              <span className="text-muted-foreground text-small shrink-0">
                {user.lastSeen ? capital(dayName(user.lastSeen)) : "Never"}
              </span>
            </Row>
          ))}
        </Rows>
      )}
      {data && data.totalPages > 1 && (
        <Pagination
          className="mt-5"
          page={page}
          pageSize={PAGE_ROWS}
          total={data.totalCount}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
