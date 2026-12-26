"use client";

import { Monitor, Smartphone } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/load-error";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";

import { capital, dayName, timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { describeDevice } from "@/utils/device";
import { RowsSkeleton } from "./RowsSkeleton";

export function Devices({ isViewing }: { isViewing: boolean }) {
  const utils = api.useUtils();
  const query = api.users.getUserSessions.useQuery();
  const refresh = () => utils.users.getUserSessions.invalidate();
  const one = api.users.deleteSession.useMutation({
    onSuccess: refresh,
    onError: (error) => toast.failed("sign out there", error),
  });
  const others = api.users.deleteOtherSessions.useMutation({
    onSuccess: refresh,
    onError: (error) => toast.failed("sign out everywhere else", error),
  });
  const isBusy = one.isPending || others.isPending;

  const here = query.data?.currentSessionId;
  const devices = [...(query.data?.sessions ?? [])].sort(
    (a, b) =>
      Number(b.id === here) - Number(a.id === here) ||
      b.updatedAt.getTime() - a.updatedAt.getTime(),
  );

  return (
    <Section title="Where you are signed in">
      {query.isLoading && <RowsSkeleton rows={2} />}
      {query.isError && <LoadError onRetry={() => void query.refetch()} />}
      <Rows>
        {devices.map(({ id, userAgent, updatedAt }) => {
          const { name, isHandheld } = describeDevice(userAgent);
          return (
            <Row
              key={id}
              lead={
                <RowMark>{isHandheld ? <Smartphone /> : <Monitor />}</RowMark>
              }
              title={name}
              facts={
                id === here
                  ? "Now, this one"
                  : `${capital(dayName(updatedAt))}, ${timeOfDay(updatedAt)}`
              }
            >
              {id !== here && !isViewing && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  aria-label={`Sign out on ${name}`}
                  onClick={() => one.mutate({ sessionId: id })}
                >
                  Sign out
                </Button>
              )}
            </Row>
          );
        })}
      </Rows>
      {devices.length > 2 && !isViewing && (
        <Button
          variant="secondary"
          className="mt-3.5"
          disabled={isBusy}
          onClick={() => others.mutate()}
        >
          Sign out everywhere else
        </Button>
      )}
    </Section>
  );
}
