"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { useHeading } from "@/components/shell/heading";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";

import { Addresses } from "../../_components/college/Addresses";
import { Admins } from "../../_components/college/Admins";
import { Details } from "../../_components/college/Details";
import { ListSkeleton } from "../../_components/ListSkeleton";
import { COLLEGES, peopleHref } from "../../_components/words";

export default function CollegePage() {
  const orgId = useSearchParams().get("id") ?? "";
  const { data, error, refetch } = api.superAdmin.getOrganization.useQuery(
    { orgId },
    { retry: (count, { data }) => data?.code !== "NOT_FOUND" && count < 2 },
  );
  useHeading(data?.name ?? "College", COLLEGES);

  if (!data) {
    return error?.data?.code === "NOT_FOUND" ? (
      <EmptyState thing="books" title="This college is not there" />
    ) : error ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ListSkeleton />
    );
  }
  const count = (value = 0) => value.toLocaleString("en-IN");
  return (
    <div className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start">
      <div>
        <Admins college={data} />
        <Addresses college={data} />
        <Details key={data.updatedAt.getTime()} college={data} />
      </div>
      <Panel title="People" className="max-lg:mt-9">
        <Facts
          items={[
            { name: "Students", value: count(data.people.STUDENT) },
            { name: "Mentors", value: count(data.people.MENTOR) },
            { name: "Instructors", value: count(data.people.INSTRUCTOR) },
          ]}
        />
        <Button asChild variant="secondary" className="bg-track mt-3 w-full">
          <Link href={peopleHref(data.id)}>See them</Link>
        </Button>
      </Panel>
    </div>
  );
}
