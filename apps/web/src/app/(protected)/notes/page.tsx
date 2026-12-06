"use client";

import {
  GridSkeleton,
  PageHeaderSkeleton,
} from "@/components/loader/Skeletons";
import { api } from "@/trpc/react";
import { NotesComponent } from "./_components/Notes";

export default function NotesPage() {
  const q = api.notes.getNotes.useQuery();
  if (q.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeaderSkeleton />
        <GridSkeleton
          count={6}
          className="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3"
        />
      </div>
    );
  }
  return <NotesComponent notes={q.data ?? []} />;
}
