import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Parts } from "@tutly/ui/parts";

import { StatusMark } from "./StatusMark";

/** A row that opens something: the whole line is the link. */
export function LinkRow({
  href,
  mark,
  title,
  facts,
  aside,
}: {
  href: string;
  mark: React.ReactNode;
  title: string;
  facts: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group flex min-w-0 items-center gap-3 rounded-lg py-3.25 md:gap-3.5"
      >
        <StatusMark>{mark}</StatusMark>
        <span className="min-w-0 flex-1">
          <span className="text-item line-clamp-2 underline-offset-4 group-hover:underline">
            {title}
          </span>
          <Parts className="text-muted-foreground text-small">{facts}</Parts>
        </span>
        {aside}
        <ChevronRight
          aria-hidden
          className="text-muted-foreground size-4.5 shrink-0"
        />
      </Link>
    </li>
  );
}
