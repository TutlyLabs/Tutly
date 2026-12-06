"use client";

import { FolderX } from "lucide-react";

import { PageHeaderSkeleton } from "@/components/loader/Skeletons";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import { api } from "@/trpc/react";
import Drive from "./_components/Drive";

export default function DrivePage() {
  const q = api.drive.getUserFiles.useQuery();
  if (q.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeaderSkeleton />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[4.5rem] rounded-xl" />
          ))}
        </div>
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Drive" />
        <Card>
          <EmptyState
            icon={<FolderX />}
            title="Could not load your files"
            description="Something went wrong while fetching your drive."
            action={
              <Button variant="outline" size="sm" onClick={() => q.refetch()}>
                Try again
              </Button>
            }
          />
        </Card>
      </div>
    );
  }
  return <Drive uploadedFiles={q.data} />;
}
