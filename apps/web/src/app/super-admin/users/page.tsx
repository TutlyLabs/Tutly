"use client";

import { api } from "@/trpc/react";
import { Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { UserLink } from "@/components/UserLink";
import { useQueryState } from "nuqs";

import { Badge } from "@tutly/ui/badge";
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

export default function UsersPage() {
  const [search, setSearch] = useQueryState("search", { defaultValue: "" });
  const [orgId] = useQueryState("orgId", { defaultValue: "" });
  const [roleFilter, setRoleFilter] = useQueryState("role", {
    defaultValue: "",
  });
  const [page, setPage] = useState(1);

  const { data, isLoading } = api.superAdmin.listUsers.useQuery({
    page,
    limit: 15,
    search: search || undefined,
    orgId: orgId || undefined,
    role: (roleFilter as any) || undefined,
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Users"
        description="Browse and search all users across all organizations."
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
              aria-label="Search users"
              placeholder="Search by name, email, or username..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>
          <NativeSelect
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="w-full sm:w-44"
          >
            <option value="">All roles</option>
            <option value="INSTRUCTOR">Instructor</option>
            <option value="ADMIN">Admin</option>
            <option value="MENTOR">Mentor</option>
            <option value="STUDENT">Student</option>
            <option value="SUPER_ADMIN">Super admin</option>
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
                    <TableHead>User</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Last seen</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <UserLink
                          username={user.username}
                          target="_blank"
                          className="flex items-center gap-3 transition-opacity hover:opacity-80"
                        >
                          {user.image ? (
                            <Image
                              src={user.image}
                              alt=""
                              width={32}
                              height={32}
                              className="size-8 rounded-full"
                            />
                          ) : (
                            <div className="bg-muted text-muted-foreground flex size-8 items-center justify-center rounded-full text-xs font-medium">
                              {user.name?.[0]?.toUpperCase() || "?"}
                            </div>
                          )}
                          <div>
                            <p className="font-medium underline-offset-4 hover:underline">
                              {user.name}
                            </p>
                            <p className="text-muted-foreground text-xs">
                              @{user.username}
                            </p>
                          </div>
                        </UserLink>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {user.email || "—"}
                      </TableCell>
                      <TableCell>
                        <RoleBadge role={user.role} />
                      </TableCell>
                      <TableCell>
                        {user.organization ? (
                          <Link
                            href={`/super-admin/organizations/detail?id=${user.organization.id}`}
                            className="text-primary underline-offset-4 hover:underline"
                          >
                            {user.organization.name}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {user.lastSeen
                          ? new Date(user.lastSeen).toLocaleDateString()
                          : "Never"}
                      </TableCell>
                      <TableCell>
                        {user.banned ? (
                          <Badge variant="danger">Banned</Badge>
                        ) : user.disabledAt ? (
                          <Badge variant="muted">Disabled</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {data?.users.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={6}
                        className="text-muted-foreground h-32 text-center"
                      >
                        No users found.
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

const roleVariants: Record<
  string,
  "default" | "secondary" | "info" | "muted" | "danger"
> = {
  INSTRUCTOR: "secondary",
  ADMIN: "default",
  MENTOR: "info",
  STUDENT: "muted",
  SUPER_ADMIN: "danger",
};

function RoleBadge({ role }: { role: string }) {
  return (
    <Badge variant={roleVariants[role] ?? "muted"} className="capitalize">
      {role.replace("_", " ").toLowerCase()}
    </Badge>
  );
}
