import Link from "next/link";

import { cn } from "@tutly/utils";

/** The college's own mark when it has one, otherwise Tutly's. */
export function Brand({
  href,
  logo,
  compact,
  className,
}: {
  href: string;
  logo?: string | null;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="Tutly, home"
      className={cn(
        "flex items-center gap-2.5 rounded-[10px] text-[1.375rem] leading-none font-bold tracking-[-0.045em]",
        className,
      )}
    >
      <span className="grid size-8.5 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-white shadow-[inset_0_0_0_1px_#0000000f]">
        <img
          src={logo ?? "/figures/crest.webp"}
          alt=""
          width={34}
          height={34}
          className={logo ? "size-full object-contain" : "w-[78%]"}
        />
      </span>
      {!compact && "Tutly"}
    </Link>
  );
}
