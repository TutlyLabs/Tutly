import { ShareLink } from "@/components/share/ShareLink";
import { sharedPath } from "@/lib/planner/hrefs";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";

export function ShareTracker({
  id,
  title,
  label,
}: {
  id: string;
  title: string;
  label?: string;
}) {
  const { unsent } = usePlan();
  const share = api.planner.share.useMutation({
    onError: () => toast.failed("make the link"),
  });
  const stop = api.planner.stopSharing.useMutation({
    onSuccess: () => share.reset(),
  });
  return (
    <ShareLink
      title={title}
      message={`${title}, the list I use`}
      heading="Share this tracker"
      label={label}
      // What was made a moment ago has to reach the server first.
      isDisabled={unsent > 0}
      path={share.data && sharedPath(share.data.key)}
      isEnding={stop.isPending}
      onOpen={() => !share.data && share.mutate({ id })}
      onEnd={() => stop.mutateAsync({ id })}
    >
      Your friends get the same list, at zero. They see your first name, and
      never how far you are.
    </ShareLink>
  );
}
