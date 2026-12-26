"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import { SearchBox } from "@/components/teach/SearchBox";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";

import { CollegeRows } from "../_components/CollegeRows";
import { ListSkeleton } from "../_components/ListSkeleton";
import { COLLEGES } from "../_components/words";

const PAGE_ROWS = 20;

export default function CollegesPage() {
  const [text, setText] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounce(text.trim(), 300);
  const { data, isError, refetch } = api.superAdmin.listOrganizations.useQuery(
    { search: search || undefined, page, limit: PAGE_ROWS },
    { placeholderData: keepPreviousData },
  );
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <SearchBox
          label="Name or code"
          value={text}
          onChange={(value) => {
            setText(value);
            setPage(1);
          }}
          className="max-md:w-full md:w-64"
        />
        <Button asChild className="max-md:w-full">
          <Link href={`${COLLEGES}/new`}>
            <Plus />
            Add a college
          </Link>
        </Button>
      </div>
      {!data ? (
        isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <ListSkeleton />
        )
      ) : data.organizations.length === 0 ? (
        <p className="text-muted-foreground py-6">
          {search ? `No college is called “${search}”.` : "No college yet."}
        </p>
      ) : (
        <CollegeRows colleges={data.organizations} />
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
