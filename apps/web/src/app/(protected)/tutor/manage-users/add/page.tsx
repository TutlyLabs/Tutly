"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { AddListPage } from "../_components/college/list/AddListPage";

export default function Page() {
  const sp = useSearchParams();
  const canAdd = useCan("user", "create");
  const look = useLook();
  if (look !== "new" || !canAdd) return <Navigate to="/tutor/manage-users" />;
  return <AddListPage courseId={sp.get("course") ?? undefined} />;
}
