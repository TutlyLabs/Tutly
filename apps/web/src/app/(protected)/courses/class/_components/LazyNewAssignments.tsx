"use client";

import { Skeleton } from "@tutly/ui/skeleton";

import { lazy } from "@/lib/lazy";

export default lazy(
  () => import("./NewAssignments"),
  <Skeleton className="h-[60vh] w-full" />,
);
