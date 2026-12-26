"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { CopyAssignments } from "../_components/copy/CopyAssignments";

export default function CopyAssignmentsPage() {
  const sp = useSearchParams();
  const into = sp.get("into")?.split(",").filter(Boolean) ?? [];
  const canCopy = useCan("assignment", "create");
  const look = useLook();
  if (look !== "new" || !canCopy || into.length === 0)
    return <Navigate to="/tutor/assignments" />;
  return (
    <CopyAssignments into={into} from={sp.get("from")} only={sp.get("only")} />
  );
}
