"use client";

import { ClipboardCheck, CodeXml, GraduationCap } from "lucide-react";
import Image from "next/image";

import ThemeToggle from "@/components/ThemeToggle";
import { getVersion } from "@/lib/version";

const FEATURES = [
  {
    icon: GraduationCap,
    title: "Learn",
    description: "Courses, live classes and recordings, organised by week.",
  },
  {
    icon: CodeXml,
    title: "Build",
    description: "Solve assignments in a browser playground, no setup needed.",
  },
  {
    icon: ClipboardCheck,
    title: "Get reviewed",
    description: "Mentor feedback and scores on every submission.",
  },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <Image
        src="/logo-with-bg.png"
        alt=""
        width={36}
        height={36}
        priority
        className="size-9 rounded-lg border"
      />
      <span className="text-foreground text-base font-semibold tracking-tight">
        Tutly
      </span>
    </div>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const version = getVersion();

  return (
    <div className="bg-background grid min-h-dvh lg:grid-cols-2">
      <aside className="bg-sidebar relative hidden overflow-hidden border-r lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(var(--border) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
            maskImage: "linear-gradient(to bottom, black 20%, transparent 90%)",
            WebkitMaskImage:
              "linear-gradient(to bottom, black 20%, transparent 90%)",
          }}
        />

        <div className="relative">
          <Brand />
        </div>

        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <p className="text-foreground text-3xl font-semibold tracking-tight text-balance xl:text-4xl">
              Learn, build and get reviewed in one place.
            </p>
            <p className="text-muted-foreground text-sm text-pretty">
              Tutly brings your classes, assignments and mentor feedback
              together, so you always know what to do next.
            </p>
          </div>
          <ul className="space-y-4">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-foreground text-sm font-medium">{title}</p>
                  <p className="text-muted-foreground text-sm">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-muted-foreground relative text-xs tabular-nums">
          {version}
        </p>
      </aside>

      <main className="relative flex min-h-dvh flex-col px-4 sm:px-6 lg:min-h-0">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center py-16">
          <div className="w-full sm:max-w-sm">
            <div className="mb-8 lg:hidden">
              <Brand />
            </div>
            {children}
          </div>
        </div>
        <p className="text-muted-foreground pb-3 text-xs tabular-nums lg:hidden">
          {version}
        </p>
      </main>
    </div>
  );
}
