"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { NewPersonPage } from "../_components/college/NewPersonPage";

export default function Page() {
  const sp = useSearchParams();
  const canAdd = useCan("user", "create");
  const look = useLook();
  if (look !== "new" || !canAdd) return <Navigate to="/tutor/manage-users" />;
  return <NewPersonPage courseId={sp.get("course") ?? undefined} />;
}
