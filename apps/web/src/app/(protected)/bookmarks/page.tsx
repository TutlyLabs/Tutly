"use client";

import { Bookmark } from "lucide-react";

import {
  ListSkeleton,
  PageHeaderSkeleton,
} from "@/components/loader/Skeletons";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { api } from "@/trpc/react";
import Bookmarks from "./_components/Bookmarks";

export default function BookmarksPage() {
  const q = api.bookmarks.getUserBookmarks.useQuery();
  if (q.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeaderSkeleton />
        <ListSkeleton rows={6} />
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Bookmarks" />
        <Card>
          <EmptyState
            icon={<Bookmark />}
            title="Could not load bookmarks"
            description="Something went wrong while fetching your saved items."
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
  return <Bookmarks bookmarks={q.data} />;
}
