import Link from "next/link";

import { cn } from "@tutly/utils";

export function Section({
  title,
  link,
  first,
  children,
}: {
  title: string;
  link?: { label: string; href: string };
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(!first && "mt-9")}>
      <div className="mb-2.5 flex items-baseline justify-between gap-2.5">
        <h2 className="text-section">{title}</h2>
        {link && (
          <Link
            href={link.href}
            className="text-muted-foreground text-small hover:text-foreground relative font-medium transition-colors duration-150 after:absolute after:-inset-3"
          >
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
