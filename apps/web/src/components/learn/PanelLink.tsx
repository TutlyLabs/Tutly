import Link from "next/link";
import { ChevronRight } from "lucide-react";

/** The title of a panel that leads to the page behind it. */
export function PanelLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group -my-1.5 flex items-center justify-between gap-3 rounded-lg py-1.5 underline-offset-4 hover:underline"
    >
      {children}
      <ChevronRight
        className="text-muted-foreground size-4.25 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}
