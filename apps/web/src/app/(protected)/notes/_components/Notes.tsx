"use client";

import type { NoteCategory, Notes } from "@tutly/db/browser";
import { formatDistanceToNow } from "date-fns";
import {
  BookOpen,
  FileQuestion,
  NotebookPen,
  ScrollText,
  Search,
} from "lucide-react";
import { useState } from "react";
import Link from "next/link";

import ContentPreview from "@/components/ContentPreview";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Input } from "@tutly/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";

interface CausedObjects {
  courseId: string;
  classId: string;
}

const getNoteDetails = (
  category: NoteCategory,
  objectId: string,
  causedObjects: CausedObjects,
) => {
  const config = {
    ASSIGNMENT: {
      icon: ScrollText,
      href: `/assignments/detail?id=${objectId}`,
      style: "bg-warning/12 text-warning",
      label: "Assignment",
    },
    CLASS: {
      icon: BookOpen,
      href: `/courses/class?id=${causedObjects?.courseId}&classId=${objectId}`,
      style: "bg-primary/10 text-primary",
      label: "Class",
    },
    DOUBT: {
      icon: FileQuestion,
      href: `/doubts/${objectId}`,
      style: "bg-success/12 text-success",
      label: "Doubt",
    },
  };

  return config[category];
};

export const NotesComponent = ({ notes }: { notes: Notes[] }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const categories = [
    "ALL",
    ...Array.from(new Set(notes.map((n) => n.category))),
  ];
  const allTags = Array.from(new Set(notes.flatMap((note) => note.tags)));

  const filteredNotes = notes.filter((note) => {
    const searchLower = searchTerm.toLowerCase();

    const matchesDescription = note.description
      ?.toLowerCase()
      .includes(searchLower);

    const matchesJsonContent =
      note.descriptionJson && typeof note.descriptionJson === "object"
        ? JSON.stringify(note.descriptionJson)
            .toLowerCase()
            .includes(searchLower)
        : false;

    const matchesTags = note.tags.some((tag) =>
      tag.toLowerCase().includes(searchLower),
    );

    const matchesSearch =
      matchesDescription || matchesJsonContent || matchesTags;

    const matchesSelectedTags =
      selectedTags.length === 0 ||
      selectedTags.every((tag) => note.tags.includes(tag));

    return matchesSearch && matchesSelectedTags;
  });

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notes"
        description={`${notes.length} ${notes.length === 1 ? "note" : "notes"} saved from your classes, assignments and doubts.`}
      />

      <Tabs defaultValue="ALL" className="flex w-full flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="max-w-full self-start">
            {categories.map((category) => (
              <TabsTrigger key={category} value={category}>
                {category.charAt(0) + category.slice(1).toLowerCase()}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="relative w-full sm:max-w-xs">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              placeholder="Search notes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
              aria-label="Search notes"
            />
          </div>
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {allTags.map((tag) => (
              <Button
                key={tag}
                size="sm"
                variant={selectedTags.includes(tag) ? "default" : "outline"}
                aria-pressed={selectedTags.includes(tag)}
                onClick={() => toggleTag(tag)}
                className="rounded-full"
              >
                {tag}
              </Button>
            ))}
          </div>
        )}

        {categories.map((category) => {
          const visibleNotes = filteredNotes.filter(
            (note) => category === "ALL" || note.category === category,
          );
          return (
            <TabsContent key={category} value={category} className="m-0">
              {visibleNotes.length === 0 ? (
                <NotesEmptyState
                  hasNotes={notes.length > 0}
                  hasSearch={searchTerm.length > 0 || selectedTags.length > 0}
                  category={category}
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleNotes.map((note) => {
                    const details = getNoteDetails(
                      note.category,
                      note.objectId,
                      note.causedObjects as unknown as CausedObjects,
                    );
                    const Icon = details.icon;

                    return (
                      <Card
                        key={note.id}
                        className="flex flex-col gap-3 p-4 sm:p-5"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`grid size-9 shrink-0 place-items-center rounded-lg ${details.style}`}
                          >
                            <Icon className="size-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-foreground text-sm font-medium">
                              {details.label}
                            </p>
                            <p className="text-muted-foreground text-xs">
                              {formatDistanceToNow(note.createdAt, {
                                addSuffix: true,
                              })}
                            </p>
                          </div>
                          <Link
                            href={details.href}
                            className="text-primary text-sm font-medium underline-offset-4 hover:underline"
                          >
                            View
                          </Link>
                        </div>
                        <div className="prose prose-sm dark:prose-invert text-foreground/90 max-w-none">
                          <ContentPreview
                            content={note.description || ""}
                            jsonContent={note.descriptionJson}
                            className="text-sm"
                          />
                        </div>
                        {note.tags.length > 0 && (
                          <div className="mt-auto flex flex-wrap gap-1.5">
                            {note.tags.map((tag) => (
                              <Badge key={tag} variant="muted">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
};

function NotesEmptyState({
  hasNotes,
  hasSearch,
  category,
}: {
  hasNotes: boolean;
  hasSearch: boolean;
  category: string;
}) {
  const heading = hasSearch
    ? "No notes match your filters"
    : hasNotes
      ? `No ${category === "ALL" ? "" : category.toLowerCase()} notes yet`.replace(
          /\s+/g,
          " ",
        )
      : "No notes yet";

  const message = hasSearch
    ? "Try clearing the search or tag filters to see all your notes."
    : "Open a class, assignment or doubt and write a note there. It will show up here.";

  return (
    <Card>
      <EmptyState
        icon={<NotebookPen />}
        title={heading}
        description={message}
        action={
          hasSearch ? undefined : (
            <Button asChild size="sm" variant="outline">
              <Link href="/courses">Go to courses</Link>
            </Button>
          )
        }
      />
    </Card>
  );
}
