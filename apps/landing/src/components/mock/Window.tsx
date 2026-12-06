import type { ReactNode } from "react";

export function Window({
  title,
  label,
  children,
  className = "",
}: {
  title: string;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={`bg-navy text-navy-text border-navy-line @container overflow-hidden rounded-2xl border shadow-(--shadow-window) ${className}`}
    >
      <div
        aria-hidden
        className="border-navy-line flex items-center gap-3 border-b px-4 py-2.5"
      >
        <span className="flex gap-1.5">
          <i className="bg-navy-line size-2.5 rounded-full" />
          <i className="bg-navy-line size-2.5 rounded-full" />
          <i className="bg-navy-line size-2.5 rounded-full" />
        </span>
        <span className="text-navy-muted truncate font-mono text-[0.6875rem]">
          {title}
        </span>
      </div>
      <div aria-hidden>{children}</div>
    </div>
  );
}

export function Pill({
  tone = "muted",
  children,
}: {
  tone?: "muted" | "pass" | "amber" | "blue" | "fail";
  children: ReactNode;
}) {
  const tones = {
    muted: "bg-navy-raised text-navy-muted",
    pass: "bg-pass/15 text-pass",
    amber: "bg-amber/15 text-amber",
    blue: "bg-app-blue/20 text-[oklch(0.82_0.1_258)]",
    fail: "bg-fail/15 text-fail",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-medium whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
