import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";

import { plural } from "@/lib/plural";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";

import type { Book } from "./book";
import { lacksIn } from "./book";
import { marksHref } from "./hrefs";

/** What is still open, and the way to a new column. */
export function ColumnsPanel({
  courseId,
  book,
  onAdd,
}: {
  courseId: string;
  book: Book;
  onAdd: () => void;
}) {
  const { canType, columns, students } = book;
  const open = canType
    ? columns
        .map(({ id, name }) => ({
          href: marksHref(courseId, id),
          title: `${lacksIn(book, id).length} without a mark`,
          detail: name,
          count: lacksIn(book, id).length,
        }))
        .filter(({ count }) => count > 0)
    : [];
  const waiting = students.reduce((sum, { work }) => sum + work.waiting, 0);
  const rows = [
    ...open,
    ...(waiting > 0
      ? [
          {
            href: "/tutor/assignments/submissions",
            title: `${plural(waiting, "hand-in")} to mark`,
            detail: "Assignments",
          },
        ]
      : []),
  ];
  if (rows.length === 0 && !canType) return null;
  return (
    <aside className="grid content-start gap-4 max-lg:mt-8">
      {rows.length > 0 && (
        <Panel title="Still open">
          <ul className="-mb-1.5">
            {rows.map(({ href, title, detail }) => (
              <li key={`${href} ${detail}`}>
                <Link
                  href={href}
                  className="group flex items-center justify-between gap-3 rounded-lg py-1.75"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[0.90625rem] font-[550] underline-offset-4 group-hover:underline">
                      {title}
                    </span>
                    <span className="text-muted-foreground text-small block truncate">
                      {detail}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="text-muted-foreground size-4.25 shrink-0"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {canType && (
        <Panel title="Another exam?">
          <p className="text-muted-foreground text-[0.90625rem]">
            A mid-term, a viva or a project gets a column of its own.
          </p>
          <Button variant="secondary" className="mt-3.5 w-full" onClick={onAdd}>
            <Plus />
            New column
          </Button>
        </Panel>
      )}
    </aside>
  );
}
