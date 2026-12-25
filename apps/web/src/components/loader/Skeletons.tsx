"use client";

import { PageHeaderSkeleton as HeaderSkeleton } from "@tutly/ui/page-header";
import { Skeleton, SkeletonLine } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";

interface SkeletonProps {
  className?: string;
}

export function PageHeaderSkeleton({ className }: SkeletonProps) {
  return <HeaderSkeleton className={className} />;
}

export function ListSkeleton({
  rows = 6,
  className,
}: SkeletonProps & { rows?: number }) {
  return (
    <div className={cn("bg-card divide-y rounded-2xl border", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3.5 px-4 py-3">
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <SkeletonLine className="w-3/5" />
            <SkeletonLine className="w-2/5" />
          </div>
          <Skeleton className="h-[22px] w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function GridSkeleton({
  count = 6,
  className,
}: SkeletonProps & { count?: number }) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        className,
      )}
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="bg-card overflow-hidden rounded-2xl border">
          <Skeleton className="aspect-video w-full rounded-none" />
          <div className="p-4">
            <SkeletonLine className="w-3/4" />
            <SkeletonLine className="w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CalendarSkeleton({ className }: SkeletonProps) {
  return (
    <div className={cn("flex h-full gap-4", className)}>
      <div className="bg-card hidden w-72 shrink-0 rounded-2xl border p-4 md:block">
        <SkeletonLine className="w-24" lineClassName="mb-3 h-6" />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="py-2">
            <SkeletonLine className="w-3/4" />
            <SkeletonLine className="w-1/2" />
          </div>
        ))}
      </div>
      <div className="bg-card flex-1 rounded-2xl border p-4">
        <div className="mb-4 flex items-center justify-between">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 35 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Neutral placeholder for pages that have no skeleton of their own yet. */
export function PageSkeleton({ className }: SkeletonProps) {
  return (
    <div aria-busy className={className}>
      <PageHeaderSkeleton />
      <ListSkeleton rows={7} className="mt-6" />
    </div>
  );
}

export function AppShellSkeleton() {
  return (
    <div aria-busy className="bg-frame flex h-dvh w-full overflow-hidden">
      <div className="hidden w-[236px] shrink-0 flex-col px-3 md:flex">
        <div className="flex h-[60px] items-center gap-2.5 pt-1 pl-0.5">
          <Skeleton className="size-9 rounded-lg" />
          <Skeleton className="h-3 w-28" />
        </div>
        <Skeleton className="mt-2 h-9 rounded-lg" />
        <div className="mt-3 space-y-0.5">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="flex h-9 items-center gap-3 px-2.5">
              <Skeleton className="size-[18px] rounded" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pr-2">
        <div className="bg-background flex shrink-0 items-center gap-2 border-b px-4 pt-[env(safe-area-inset-top)] md:hidden">
          <div className="flex h-14 flex-1 items-center gap-2">
            <Skeleton className="size-8 rounded-lg" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="size-[30px] rounded-full" />
        </div>
        <div className="bg-background min-h-0 flex-1 overflow-hidden px-4 pt-6 md:rounded-3xl md:px-8 md:pt-8">
          <PageSkeleton />
        </div>
        <div className="bg-background h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 border-t md:hidden" />
      </div>
    </div>
  );
}
