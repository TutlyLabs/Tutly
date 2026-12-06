"use client";

import { api } from "@/trpc/react";
import { Building2, Globe, Users, Clock, ArrowRight } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";

import { StatusBadge } from "./_components/StatusBadge";

export default function SuperAdminDashboard() {
  const { data: stats, isLoading } = api.superAdmin.dashboardStats.useQuery();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Dashboard"
          description="Platform-wide overview of all organizations and users."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-[78px] rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description="Platform-wide overview of all organizations and users."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Organizations"
          value={stats?.orgCount ?? 0}
          icon={Building2}
          tone="primary"
          href="/super-admin/organizations"
        />
        <StatCard
          title="Total users"
          value={stats?.userCount ?? 0}
          icon={Users}
          tone="success"
          href="/super-admin/users"
        />
        <StatCard
          title="Active domains"
          value={stats?.activeDomainsCount ?? 0}
          icon={Globe}
          tone="info"
          href="/super-admin/domains"
        />
        <StatCard
          title="Pending orgs"
          value={stats?.pendingOrgsCount ?? 0}
          icon={Clock}
          tone="warning"
          href="/super-admin/organizations?status=PENDING"
        />
      </div>

      <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
          <h2 className="text-base font-semibold">Recent organizations</h2>
          <Link
            href="/super-admin/organizations"
            className="text-primary flex items-center gap-1 text-sm underline-offset-4 hover:underline"
          >
            View all <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="divide-border divide-y">
          {stats?.recentOrgs?.length === 0 && (
            <EmptyState
              icon={<Building2 />}
              title="No organizations yet"
              description="Create your first organization to see it here."
            />
          )}
          {stats?.recentOrgs?.map((org) => (
            <Link
              key={org.id}
              href={`/super-admin/organizations/detail?id=${org.id}`}
              className="hover:bg-muted/60 flex items-center justify-between gap-3 px-4 py-3 transition-colors sm:px-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold">
                  {org.name[0]?.toUpperCase() || "O"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{org.name}</p>
                  <p className="text-muted-foreground font-mono text-xs">
                    {org.orgCode}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="text-muted-foreground hidden text-sm tabular-nums sm:inline">
                  {org._count.users} users
                </span>
                <StatusBadge status={org.status} />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

const toneMap = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/12 text-success",
  info: "bg-info/12 text-info",
  warning: "bg-warning/12 text-warning",
};

function StatCard({
  title,
  value,
  icon: Icon,
  tone,
  href,
}: {
  title: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof toneMap;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="bg-card hover:border-foreground/20 rounded-xl border p-4 shadow-xs transition-[border-color,box-shadow] hover:shadow-sm sm:p-5"
    >
      <div className="flex items-center gap-3">
        <div
          className={`grid size-9 shrink-0 place-items-center rounded-lg ${toneMap[tone]}`}
        >
          <Icon className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="text-muted-foreground text-sm">{title}</p>
          <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
            {value.toLocaleString()}
          </p>
        </div>
      </div>
    </Link>
  );
}
