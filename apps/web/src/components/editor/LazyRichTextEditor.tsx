"use client";

import { Skeleton } from "@tutly/ui/skeleton";

import { lazy } from "@/lib/lazy";

export default lazy(
  () => import("./RichTextEditor"),
  <Skeleton className="h-64 w-full" />,
);
