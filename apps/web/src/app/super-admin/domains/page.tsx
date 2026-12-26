"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";
import { Globe } from "lucide-react";

import { api } from "@/trpc/react";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { TabRow } from "@tutly/ui/tab-row";

import { ListSkeleton } from "../_components/ListSkeleton";
import {
  ADDRESS_STATUS,
  collegeHref,
  type AddressStatus,
} from "../_components/words";

const PAGE_ROWS = 20;
const LISTS = [
  { name: "all", label: "All" },
  { name: "ACTIVE", label: "In use" },
  { name: "PENDING_VERIFICATION", label: "Waiting" },
] as const;
type List = (typeof LISTS)[number]["name"];

export default function AddressesPage() {
  const [list, setList] = useState<List>("all");
  const [page, setPage] = useState(1);
  const status: AddressStatus | undefined = list === "all" ? undefined : list;
  const { data, isError, refetch } = api.superAdmin.listDomainsPage.useQuery(
    { status, page, limit: PAGE_ROWS },
    { placeholderData: keepPreviousData },
  );
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <TabRow<List>
        label="Which addresses"
        tabs={LISTS}
        value={list}
        onChange={(name) => {
          setList(name);
          setPage(1);
        }}
        className="mb-3"
      />
      {!data ? (
        isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <ListSkeleton />
        )
      ) : data.items.length === 0 ? (
        <p className="text-muted-foreground py-6">No address here.</p>
      ) : (
        <Rows>
          {data.items.map(({ id, domain, status, organization }) => (
            <Row
              key={id}
              className="relative"
              lead={
                <RowMark>
                  <Globe />
                </RowMark>
              }
              title={
                <Link
                  href={collegeHref(organization.id)}
                  className="after:absolute after:inset-0"
                >
                  {domain}
                </Link>
              }
              facts={[organization.name, ADDRESS_STATUS[status]]}
            />
          ))}
        </Rows>
      )}
      {data && data.totalPages > 1 && (
        <Pagination
          className="mt-5"
          page={page}
          pageSize={PAGE_ROWS}
          total={data.total}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
