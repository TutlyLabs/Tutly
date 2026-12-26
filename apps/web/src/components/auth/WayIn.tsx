import type { ReactNode } from "react";

import { cn } from "@tutly/utils";

/** One narrow column: what every page looks like before somebody is inside. */
export function WayIn({
  sign,
  title,
  text,
  foot,
  children,
}: {
  sign: ReactNode;
  title: ReactNode;
  text?: ReactNode;
  foot?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh justify-items-center px-5 pt-[max(3rem,env(safe-area-inset-top))] pb-8 max-md:items-start md:place-items-center md:py-10">
      <section className="grid w-full max-w-90 justify-items-center text-center">
        {sign}
        <h1 className="mt-5 text-[1.625rem] leading-tight font-[650] tracking-[-0.035em] text-balance [word-spacing:0.06em]">
          {title}
        </h1>
        {text && (
          <p className="text-muted-foreground mt-1.5 text-base leading-normal text-balance">
            {text}
          </p>
        )}
        {children && (
          <div className="mt-7.5 grid w-full gap-4 text-left">{children}</div>
        )}
        {foot && (
          <div className="text-muted-foreground text-small [&_a]:text-foreground mt-6.5 max-w-82.5 leading-[1.55] text-balance [&_a]:font-medium">
            {foot}
          </div>
        )}
      </section>
    </main>
  );
}

/** The college's own mark when the address belongs to one, otherwise Tutly's. */
export function CollegeMark({
  logo,
  className,
}: {
  logo?: string | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "rounded-box grid size-14 place-items-center overflow-hidden bg-white shadow-[inset_0_0_0_1px_#0000000f]",
        className,
      )}
    >
      <img
        src={logo || "/figures/crest.webp"}
        alt=""
        width={56}
        height={56}
        className={logo ? "size-full object-contain" : "w-[78%]"}
      />
    </span>
  );
}

/** An icon in a grey circle, where the page is not about the college. */
export function RoundMark({ children }: { children: ReactNode }) {
  return (
    <span className="bg-soft grid size-14 place-items-center rounded-full [&_svg]:size-6">
      {children}
    </span>
  );
}
