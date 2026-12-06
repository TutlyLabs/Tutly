"use client";

import { useSearchParams } from "next/navigation";

import NoDataFound from "@/components/NoDataFound";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import UserPage from "./_components/UserPage";
import { PageHeader } from "@tutly/ui/page-header";
import { Card } from "@tutly/ui/card";

export default function ManageUsersPage() {
  const sp = useSearchParams();
  const search = sp.get("search") ?? undefined;
  const sort = sp.get("sort") ?? "name";
  const direction = sp.get("direction") ?? "asc";
  const filter = sp.getAll("filter");
  const page = parseInt(sp.get("page") ?? "1");
  const limit = parseInt(sp.get("limit") ?? "10");

  const q = api.users.getTutorManageUsersData.useQuery({
    search,
    sort,
    direction,
    filter,
    page,
    limit,
  });
  if (q.isLoading) return <PageLoader />;
  if (!q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Users management" />
        <Card>
          <NoDataFound
            message="Could not load users"
            description="Failed to load users data or access denied."
          />
        </Card>
      </div>
    );
  }
  const { users, totalItems, userRole, isAdmin } = q.data;
  return (
    <UserPage
      data={users}
      totalItems={totalItems}
      userRole={userRole}
      isAdmin={isAdmin}
    />
  );
}
