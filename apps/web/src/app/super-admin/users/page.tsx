"use client";

import { api } from "@/trpc/react";
import { Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { UserLink } from "@/components/UserLink";
import { useQueryState } from "nuqs";
import { keepPreviousData } from "@tanstack/react-query";
import { useDebounce } from "@tutly/hooks";

export default function UsersPage() {
  const [search, setSearch] = useQueryState("search", { defaultValue: "" });
  const [orgId] = useQueryState("orgId", { defaultValue: "" });
  const [roleFilter, setRoleFilter] = useQueryState("role", {
    defaultValue: "",
  });
  const [page, setPage] = useState(1);

  const debounced = useDebounce(search.trim(), 300);
  const { data, isLoading } = api.superAdmin.listUsers.useQuery(
    {
      page,
      limit: 15,
      search: debounced || undefined,
      orgId: orgId || undefined,
      role: (roleFilter as any) || undefined,
    },
    { placeholderData: keepPreviousData },
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
          Users
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Browse and search all users across all organizations.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1">
          <Search className="text-muted-foreground/70 absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, email, or username..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="bg-background border-border focus:border-primary focus:ring-primary/40 w-full rounded-lg border py-2 pr-4 pl-10 text-sm focus:ring-1 focus:outline-none"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="bg-background border-border focus:border-primary rounded-lg border px-3 py-2 text-sm focus:outline-none"
        >
          <option value="">All Roles</option>
          <option value="INSTRUCTOR">Instructor</option>
          <option value="ADMIN">Admin</option>
          <option value="MENTOR">Mentor</option>
          <option value="STUDENT">Student</option>
          <option value="SUPER_ADMIN">Super Admin</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-card overflow-hidden rounded-xl border">
        {isLoading ? (
          <div className="space-y-4 p-6">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="bg-muted h-12 animate-pulse rounded" />
            ))}
          </div>
        ) : (
          <>
            <table className="w-full">
              <thead>
                <tr className="bg-muted/30 border-b">
                  <th className="text-muted-foreground px-6 py-3 text-left text-xs font-medium tracking-wider uppercase">
                    User
                  </th>
                  <th className="text-muted-foreground px-6 py-3 text-left text-xs font-medium tracking-wider uppercase">
                    Email
                  </th>
                  <th className="text-muted-foreground px-6 py-3 text-left text-xs font-medium tracking-wider uppercase">
                    Role
                  </th>
                  <th className="text-muted-foreground px-6 py-3 text-left text-xs font-medium tracking-wider uppercase">
                    Organization
                  </th>
                  <th className="text-muted-foreground px-6 py-3 text-left text-xs font-medium tracking-wider uppercase">
                    Last Seen
                  </th>
                  <th className="text-muted-foreground px-6 py-3 text-left text-xs font-medium tracking-wider uppercase">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {data?.users.map((user) => (
                  <tr
                    key={user.id}
                    className="transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/50"
                  >
                    <td className="px-6 py-4">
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
                            className="h-8 w-8 rounded-full"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-medium text-indigo-600 dark:bg-indigo-900 dark:text-indigo-400">
                            {user.name?.[0]?.toUpperCase() || "?"}
                          </div>
                        )}
                        <div>
                          <p className="text-foreground font-medium hover:underline">
                            {user.name}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            @{user.username}
                          </p>
                        </div>
                      </UserLink>
                    </td>
                    <td className="text-muted-foreground px-6 py-4 text-sm">
                      {user.email || "—"}
                    </td>
                    <td className="px-6 py-4">
                      <RoleBadge role={user.role} />
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {user.organization ? (
                        <Link
                          href={`/super-admin/organizations/detail?id=${user.organization.id}`}
                          className="hover:text-primary/80 text-indigo-600"
                        >
                          {user.organization.name}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground/70">—</span>
                      )}
                    </td>
                    <td className="text-muted-foreground px-6 py-4 text-sm">
                      {user.lastSeen
                        ? new Date(user.lastSeen).toLocaleDateString()
                        : "Never"}
                    </td>
                    <td className="px-6 py-4">
                      {user.banned ? (
                        <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-900/30 dark:text-red-400">
                          Banned
                        </span>
                      ) : user.disabledAt ? (
                        <span className="bg-muted text-muted-foreground inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium">
                          Disabled
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                          Active
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {data?.users.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="text-muted-foreground px-6 py-8 text-center text-sm"
                    >
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Pagination */}
            {data && data.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-200 px-6 py-3 dark:border-gray-800">
                <p className="text-muted-foreground text-sm">
                  Page {data.currentPage} of {data.totalPages} (
                  {data.totalCount} total)
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="text-foreground/80 rounded-md border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-800"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setPage((p) => p + 1)}
                    disabled={page >= (data?.totalPages ?? 1)}
                    className="text-foreground/80 rounded-md border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-800"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: string }) {
  const colors: Record<string, string> = {
    INSTRUCTOR:
      "bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
    ADMIN: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    MENTOR: "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400",
    STUDENT: "bg-muted text-muted-foreground",
    SUPER_ADMIN: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${colors[role] || colors.STUDENT}`}
    >
      {role.replace("_", " ")}
    </span>
  );
}
