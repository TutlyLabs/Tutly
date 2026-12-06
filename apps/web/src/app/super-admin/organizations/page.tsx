"use client";

import { api } from "@/trpc/react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { useQueryState } from "nuqs";

import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";

import { NativeSelect } from "../_components/NativeSelect";
import { StatusBadge } from "../_components/StatusBadge";

export default function OrganizationsPage() {
  const [search, setSearch] = useQueryState("search", { defaultValue: "" });
  const [statusFilter, setStatusFilter] = useQueryState("status", {
    defaultValue: "",
  });
  const [page, setPage] = useState(1);

  const { data, isLoading } = api.superAdmin.listOrganizations.useQuery({
    page,
    limit: 10,
    search: search || undefined,
    status: (statusFilter as any) || undefined,
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Organizations"
        description="Manage all organizations on the platform."
        actions={
          <Button asChild>
            <Link href="/super-admin/organizations/new">
              <Plus />
              New organization
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-sm sm:flex-1">
            <Search
              aria-hidden
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
            />
            <Input
              type="text"
              aria-label="Search organizations"
              placeholder="Search by name, code, or subdomain..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>
          <NativeSelect
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full sm:w-44"
          >
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="ARCHIVED">Archived</option>
          </NativeSelect>
        </div>

        <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
          {isLoading ? (
            <div className="space-y-3 p-4 sm:p-5">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : (
            <>
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Organization</TableHead>
                    <TableHead>Code</TableHead>
                    <TableHead>Users</TableHead>
                    <TableHead>Domains</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.organizations.map((org) => (
                    <TableRow key={org.id}>
                      <TableCell>
                        <Link
                          href={`/super-admin/organizations/detail?id=${org.id}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {org.name}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <code className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono text-xs">
                          {org.orgCode}
                        </code>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {org._count.users}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {org._count.domains}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={org.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {data?.organizations.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={5}
                        className="text-muted-foreground h-32 text-center"
                      >
                        No organizations found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              {data && data.totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 sm:px-5">
                  <p className="text-muted-foreground text-sm tabular-nums">
                    Page {data.currentPage} of {data.totalPages} (
                    {data.totalCount} total)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => p + 1)}
                      disabled={page >= (data?.totalPages ?? 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
