"use client";

import { Atom, FileCode2 } from "lucide-react";
import Link from "next/link";

import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import { PageHeader } from "@tutly/ui/page-header";
import SandboxTemplates from "./_components/SandboxTemplates";

const LOCAL_PLAYGROUNDS = [
  {
    href: "/playgrounds/html-css-js",
    icon: FileCode2,
    title: "HTML / CSS / JS",
    description: "Build and preview a web page in the browser.",
  },
  {
    href: "/playgrounds/react",
    icon: Atom,
    title: "React",
    description: "Prototype React components with live preview.",
  },
];

export default function PlaygroundsPage() {
  const q = api.featureFlags.isEnabled.useQuery({ key: "sandbox_templates" });
  if (q.isLoading) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Playgrounds"
        description="Run code experiments without leaving Tutly."
      />

      {q.data ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-foreground text-base font-semibold">
            Framework templates
          </h2>
          <SandboxTemplates />
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="text-foreground text-base font-semibold">
            Local playgrounds
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {LOCAL_PLAYGROUNDS.map((playground) => (
              <Link
                key={playground.href}
                href={playground.href}
                className="bg-card text-card-foreground focus-visible:ring-ring hover:border-foreground/20 flex items-start gap-3 rounded-xl border p-4 shadow-xs transition-[border-color,box-shadow] hover:shadow-sm focus-visible:ring-2 focus-visible:outline-none sm:p-5"
              >
                <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                  <playground.icon className="size-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-foreground text-sm font-semibold">
                    {playground.title}
                  </h3>
                  <p className="text-muted-foreground mt-0.5 line-clamp-1 text-sm">
                    {playground.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
