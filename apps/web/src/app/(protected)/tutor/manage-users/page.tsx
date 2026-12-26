"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import PageLoader from "@/components/loader/PageLoader";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";

import { EverybodyPage } from "./_components/college/EverybodyPage";
import UserPage from "./_components/UserPage";

export default function ManageUsersPage() {
  const canManage = useCan("user", "create");
  if (useLook() !== "new") return <Users />;
  // A mentor has the own group in the reports.
  return canManage ? (
    <EverybodyPage />
  ) : (
    <Navigate to="/tutor/report?tab=students" />
  );
}

function Users() {
  const sp = useSearchParams();
  const search = sp.get("search") ?? undefined;
  const sort = sp.get("sort") ?? "name";
  const direction = sp.get("direction") ?? "asc";
  const filter = sp.getAll("filter").flatMap((list) => list.split(","));
  const page = parseInt(sp.get("page") ?? "1");
  const limit = parseInt(sp.get("limit") ?? "10");

  const q = api.users.getTutorManageUsersData.useQuery(
    { search, sort, direction, filter, page, limit },
    { placeholderData: keepPreviousData },
  );
  if (q.isLoading) return <PageLoader />;
  if (!q.data) {
    return <div>Failed to load users data or access denied.</div>;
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
