"use client";

import { Skeleton } from "@tutly/ui/skeleton";

import { lazy } from "@/lib/lazy";

export default lazy(
  () => import("./HlsVideoPlayer"),
  <Skeleton className="h-full w-full" />,
);
