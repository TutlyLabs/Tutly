"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { PersonPage } from "../_components/college/PersonPage";

export default function Page() {
  const username = useSearchParams().get("id");
  const canManage = useCan("user", "create");
  const look = useLook();
  if (look !== "new" || !canManage || !username)
    return <Navigate to="/tutor/manage-users" />;
  return <PersonPage key={username} username={username} />;
}
