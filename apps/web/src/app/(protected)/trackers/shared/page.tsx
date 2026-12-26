"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { useHeading } from "@/components/shell/heading";
import { LinkIsOver } from "@/components/track/LinkIsOver";
import { OwnerOnly } from "@/components/track/OwnerOnly";
import { SharedList } from "@/components/track/SharedList";
import { trackerHref, TRACKERS } from "@/lib/planner/hrefs";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { addTracker, copyOf } from "@/lib/planner/tracker-edits";
import { api } from "@/trpc/react";

import { CourseSkeleton } from "../../courses/_components/student/CourseSkeleton";

/** A link from a friend, opened by somebody who is signed in. */
function Shared() {
  useHeading("Trackers", TRACKERS);
  const router = useRouter();
  const key = useSearchParams().get("key") ?? "";
  const { trackers, change } = usePlan();
  const { data, isError } = api.planner.shared.useQuery(
    { key },
    { enabled: key !== "", retry: 1 },
  );
  if (isError || !key) return <LinkIsOver />;
  if (!data) return <CourseSkeleton />;
  return (
    <div className="max-md:[--shared-bottom:calc(4rem+env(safe-area-inset-bottom))]">
      <SharedList
        list={data}
        note={
          data.kind === "LIST" || data.perDay
            ? "It shows on your day from now on."
            : "It is yours then, at zero."
        }
        onUse={(perDay) => {
          const { id, ...changes } = addTracker(trackers, copyOf(data, perDay));
          change(changes);
          router.replace(trackerHref(id));
        }}
      />
    </div>
  );
}

export default function Page() {
  return (
    <OwnerOnly>
      <Shared />
    </OwnerOnly>
  );
}
