"use client";

import Link from "next/link";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Section, SectionAction } from "@tutly/ui/section";

import { CollegeRows } from "./_components/CollegeRows";
import { ListSkeleton } from "./_components/ListSkeleton";
import { NotificationSending } from "./_components/NotificationSending";
import { COLLEGES } from "./_components/words";

const SHOWN = 5;

export default function ConsoleHome() {
  const stats = api.superAdmin.dashboardStats.useQuery();
  const colleges = api.superAdmin.listOrganizations.useQuery({ limit: SHOWN });
  const count = (value: number | undefined) =>
    value?.toLocaleString("en-IN") ?? "…";

  return (
    <div className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start">
      <div>
        <Section
          title="Colleges"
          className="mt-0"
          aside={
            <SectionAction asChild>
              <Link href={COLLEGES}>All colleges</Link>
            </SectionAction>
          }
        >
          {colleges.data ? (
            colleges.data.organizations.length > 0 ? (
              <CollegeRows colleges={colleges.data.organizations} />
            ) : (
              <EmptyState
                thing="books"
                title="No college yet"
                action={
                  <Button asChild>
                    <Link href={`${COLLEGES}/new`}>Add a college</Link>
                  </Button>
                }
              />
            )
          ) : colleges.isError ? (
            <LoadError onRetry={() => void colleges.refetch()} />
          ) : (
            <ListSkeleton rows={2} />
          )}
        </Section>
        <NotificationSending />
      </div>
      <Panel title="On Tutly" className="max-lg:mt-9">
        <Facts
          items={[
            { name: "Colleges", value: count(stats.data?.orgCount) },
            { name: "People", value: count(stats.data?.userCount) },
            {
              name: "Addresses that work",
              value: count(stats.data?.activeDomainsCount),
            },
          ]}
        />
      </Panel>
    </div>
  );
}
