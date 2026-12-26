"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import Playground from "../_components/Playground";
import { hrefOf, kindOf, PAGE } from "../_components/start/kinds";

/** What a link to somebody's playground opens. */
export default function SharedPlaygroundPage() {
  const { user } = useAuthSession();
  const shareId = useSearchParams().get("id") ?? "";
  const { data, error, refetch } = api.drafts.shared.useQuery(
    { shareId },
    {
      enabled: Boolean(user),
      retry: false,
      // What a visitor has changed must not be replaced under their hands.
      staleTime: Infinity,
      meta: { isSaidByPage: true },
    },
  );

  if (error?.data?.code === "NOT_FOUND")
    return (
      <EmptyPage
        thing="hourglass"
        title="This link does not work any more"
        action={
          <Button asChild>
            <Link href="/playgrounds">Open the playgrounds</Link>
          </Button>
        }
      >
        Whoever sent it can make a new one.
      </EmptyPage>
    );
  if (error) return <LoadError onRetry={() => void refetch()} />;
  if (!user || !data) return <PageLoader />;
  if (data.isOwn) return <Navigate to={hrefOf(data.place)} />;

  const { template } = data.place;
  // Neither "html-css-js" nor "static" has to be put together first.
  const isPage = kindOf(template).template === PAGE;
  return (
    <Playground
      key={shareId}
      template={isPage ? "static" : (template as "react")}
      initialFiles={data.files}
      currentUser={user}
      shared={{ template, title: data.title, by: data.by.name }}
    />
  );
}
