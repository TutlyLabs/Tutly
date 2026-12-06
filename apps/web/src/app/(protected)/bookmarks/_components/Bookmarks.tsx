"use client";

import type { BookMarkCategory, BookMarks } from "@tutly/db/browser";
import { formatDistanceToNow } from "date-fns";
import {
  Bell,
  Bookmark,
  BookOpen,
  ChevronRight,
  FileQuestion,
  ScrollText,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";

interface CausedObjects {
  courseId: string;
  classId: string;
}

const getBookmarkDetails = (
  category: BookMarkCategory,
  objectId: string,
  causedObjects: CausedObjects,
) => {
  const config = {
    ASSIGNMENT: {
      icon: ScrollText,
      href: `/assignments/detail?id=${objectId}`,
      bg: "bg-warning/12",
      fg: "text-warning",
      label: "Assignment",
    },
    CLASS: {
      icon: BookOpen,
      href: `/courses/class?id=${causedObjects?.courseId}&classId=${objectId}`,
      bg: "bg-primary/10",
      fg: "text-primary",
      label: "Class",
    },
    DOUBT: {
      icon: FileQuestion,
      href: `/doubts/${objectId}`,
      bg: "bg-success/12",
      fg: "text-success",
      label: "Doubt",
    },
    NOTIFICATION: {
      icon: Bell,
      href: `/dashboard`,
      bg: "bg-info/12",
      fg: "text-info",
      label: "Notification",
    },
  };

  return config[category];
};

const Bookmarks = ({ bookmarks }: { bookmarks: BookMarks[] }) => {
  const categories = ["ALL", ...new Set(bookmarks.map((b) => b.category))];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Bookmarks"
        description={`${bookmarks.length} ${bookmarks.length === 1 ? "saved item" : "saved items"}`}
      />

      <Tabs defaultValue="ALL" className="flex flex-col gap-4">
        <TabsList className="max-w-full self-start">
          {categories.map((category) => (
            <TabsTrigger key={category} value={category}>
              {category.charAt(0) + category.slice(1).toLowerCase()}
            </TabsTrigger>
          ))}
        </TabsList>

        {categories.map((category) => {
          const list = bookmarks.filter(
            (b) => category === "ALL" || b.category === category,
          );
          return (
            <TabsContent key={category} value={category} className="m-0">
              {list.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<Bookmark />}
                    title="No bookmarks yet"
                    description="Open a class and use the bookmark button to save it here."
                    action={
                      <Button asChild size="sm" variant="outline">
                        <Link href="/courses">Go to courses</Link>
                      </Button>
                    }
                  />
                </Card>
              ) : (
                <ul className="bg-card divide-y overflow-hidden rounded-xl border shadow-xs">
                  {list.map((bookmark) => {
                    const details = getBookmarkDetails(
                      bookmark.category,
                      bookmark.objectId,
                      bookmark.causedObjects as unknown as CausedObjects,
                    );
                    const Icon = details.icon;
                    return (
                      <li key={bookmark.id}>
                        <Link
                          href={details.href}
                          className="hover:bg-muted/60 flex items-center gap-3 px-4 py-3 transition-colors sm:px-5"
                        >
                          <div
                            className={`grid size-9 shrink-0 place-items-center rounded-lg ${details.bg}`}
                          >
                            <Icon className={`size-4 ${details.fg}`} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-foreground text-sm font-medium">
                              {details.label}
                            </p>
                            <p className="text-muted-foreground text-xs">
                              {formatDistanceToNow(bookmark.createdAt, {
                                addSuffix: true,
                              })}
                            </p>
                          </div>
                          <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
};

export default Bookmarks;
