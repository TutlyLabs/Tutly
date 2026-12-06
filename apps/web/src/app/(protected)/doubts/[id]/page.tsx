"use client";

import { use } from "react";
import Link from "next/link";
import Image from "next/image";
import { UserLink } from "@/components/UserLink";
import { ArrowLeft, MessageSquare, Clock, ExternalLink } from "lucide-react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Badge } from "@tutly/ui/badge";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import { formatDistanceToNow } from "date-fns";

const ROLE_VARIANTS: Record<string, "warning" | "info" | "muted"> = {
  INSTRUCTOR: "warning",
  MENTOR: "info",
  STUDENT: "muted",
};

export default function DoubtDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data, isLoading } = api.doubts.getDoubtById.useQuery({ id });

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <div className="space-y-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-7 w-64" />
        </div>
        <Skeleton className="h-32 rounded-xl" />
        {[1, 2].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
    );
  }

  if (!data?.doubt) {
    return (
      <EmptyState
        icon={<MessageSquare />}
        title="Doubt not found"
        description="This doubt may have been deleted or you don't have access to it."
        action={
          <Button asChild variant="outline">
            <Link href="/community">Go to community</Link>
          </Button>
        }
      />
    );
  }

  const { doubt, communityGroupId } = data;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        eyebrow={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              href={
                communityGroupId
                  ? `/community?g=${communityGroupId}`
                  : "/community"
              }
              className="hover:text-foreground inline-flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="size-3.5" />
              {communityGroupId ? "Back to course chat" : "Community"}
            </Link>
            {doubt.course && (
              <>
                <span aria-hidden>·</span>
                <Link
                  href={`/courses/detail?id=${doubt.course.id}`}
                  className="hover:text-foreground underline-offset-4 hover:underline"
                >
                  {doubt.course.title}
                </Link>
              </>
            )}
          </span>
        }
        title={doubt.title || "Doubt"}
        actions={
          communityGroupId ? (
            <Button asChild>
              <Link href={`/community?g=${communityGroupId}`}>
                <MessageSquare />
                Open course chat
              </Link>
            </Button>
          ) : undefined
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <UserLink username={doubt.user.username} className="shrink-0">
            {doubt.user.image ? (
              <Image
                src={doubt.user.image}
                alt={doubt.user.name ?? doubt.user.username}
                width={40}
                height={40}
                className="size-10 rounded-full object-cover transition-opacity hover:opacity-80"
              />
            ) : (
              <div className="bg-primary/10 text-primary grid size-10 place-items-center rounded-full font-semibold">
                {(doubt.user.name ?? doubt.user.username)[0]?.toUpperCase()}
              </div>
            )}
          </UserLink>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <UserLink
                username={doubt.user.username}
                className="text-foreground text-sm font-semibold"
              >
                {doubt.user.name ?? doubt.user.username}
              </UserLink>
              <Badge
                variant={ROLE_VARIANTS[doubt.user.role] ?? "muted"}
                className="capitalize"
              >
                {doubt.user.role.toLowerCase()}
              </Badge>
              <span className="text-muted-foreground flex items-center gap-1 text-xs">
                <Clock className="size-3" />
                {formatDistanceToNow(new Date(doubt.createdAt), {
                  addSuffix: true,
                })}
              </span>
            </div>
            {doubt.description && (
              <p className="text-foreground mt-2 text-sm leading-relaxed whitespace-pre-wrap">
                {doubt.description}
              </p>
            )}
          </div>
        </div>
      </Card>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-foreground text-base font-semibold tabular-nums">
            {doubt.response.length}{" "}
            {doubt.response.length === 1 ? "response" : "responses"}
          </h2>
          {communityGroupId && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/community?g=${communityGroupId}`}>
                <MessageSquare />
                Continue in community
                <ExternalLink />
              </Link>
            </Button>
          )}
        </div>

        {doubt.response.length === 0 ? (
          <Card>
            <EmptyState
              icon={<MessageSquare />}
              title="No responses yet"
              description={
                communityGroupId
                  ? "Continue the conversation with your classmates in the course chat."
                  : undefined
              }
              action={
                communityGroupId ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/community?g=${communityGroupId}`}>
                      Discuss in course chat
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          </Card>
        ) : (
          doubt.response.map((resp) => (
            <Card key={resp.id} className="flex gap-3 p-4">
              <UserLink username={resp.user.username} className="shrink-0">
                {resp.user.image ? (
                  <Image
                    src={resp.user.image}
                    alt={resp.user.name ?? resp.user.username}
                    width={36}
                    height={36}
                    className="size-9 rounded-full object-cover transition-opacity hover:opacity-80"
                  />
                ) : (
                  <div className="bg-primary/10 text-primary grid size-9 place-items-center rounded-full text-sm font-semibold">
                    {(resp.user.name ?? resp.user.username)[0]?.toUpperCase()}
                  </div>
                )}
              </UserLink>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <UserLink
                    username={resp.user.username}
                    className="text-foreground text-sm font-semibold"
                  >
                    {resp.user.name ?? resp.user.username}
                  </UserLink>
                  <Badge
                    variant={ROLE_VARIANTS[resp.user.role] ?? "muted"}
                    className="capitalize"
                  >
                    {resp.user.role.toLowerCase()}
                  </Badge>
                  <span className="text-muted-foreground flex items-center gap-1 text-xs">
                    <Clock className="size-3" />
                    {formatDistanceToNow(new Date(resp.createdAt), {
                      addSuffix: true,
                    })}
                  </span>
                </div>
                <p className="text-foreground mt-1.5 text-sm leading-relaxed whitespace-pre-wrap">
                  {resp.description}
                </p>
              </div>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
