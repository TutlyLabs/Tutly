import Link from "next/link";

import type { NavLink } from "@/config/navigation";
import { cn } from "@tutly/utils";

export function NavRow({
  link: { title, url, icon: Icon },
  current,
  count,
  compact,
  onNavigate,
  className,
}: {
  link: NavLink;
  current: boolean;
  count?: number;
  /** Icon only. The name moves into the label. */
  compact?: boolean;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <Link
      href={url}
      onClick={onNavigate}
      aria-current={current ? "page" : undefined}
      aria-label={compact ? title : undefined}
      className={cn(
        "relative flex h-10 items-center gap-3 rounded-[1.25rem] px-3 transition-colors duration-150",
        current
          ? "bg-soft text-foreground font-[650]"
          : "text-nav hover:bg-soft/70 hover:text-foreground",
        compact && "w-10 justify-center px-0",
        className,
      )}
    >
      <Icon className="size-[1.1875rem] shrink-0" aria-hidden />
      {!compact && <span className="truncate">{title}</span>}
      {!!count &&
        (compact ? (
          <span className="bg-foreground absolute top-2 right-2 size-1.5 rounded-full" />
        ) : (
          <span className="text-muted-foreground ml-auto text-[0.8125rem] font-normal tabular-nums">
            <span className="sr-only">, </span>
            {count > 99 ? "99+" : count}
            <span className="sr-only"> open</span>
          </span>
        ))}
    </Link>
  );
}
