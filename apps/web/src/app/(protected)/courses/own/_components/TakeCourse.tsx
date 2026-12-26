"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { SharedClasses } from "@/components/own-course/SharedClasses";
import { useHeading } from "@/components/shell/heading";
import { LinkIsOver } from "@/components/track/LinkIsOver";
import { createIdempotencyKeys } from "@/lib/idempotency-key";
import { ownCourseHref } from "@/lib/own-course/hrefs";
import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";

import { CourseSkeleton } from "../../_components/student/CourseSkeleton";

/** A link from a friend, opened by somebody who is signed in. */
export default function TakeCourse() {
  useHeading("Courses", "/courses");
  const router = useRouter();
  const utils = api.useUtils();
  const [keys] = useState(createIdempotencyKeys);
  const key = useSearchParams().get("key") ?? "";
  const { data, isError } = api.ownCourses.shared.useQuery(
    { key },
    { enabled: key !== "", retry: 1 },
  );
  const take = api.ownCourses.take.useMutation({
    onSuccess: ({ id }) => {
      void utils.ownCourses.list.invalidate();
      void utils.planner.courseWork.invalidate();
      router.replace(ownCourseHref(id));
    },
    onError: () => toast.failed("add the course"),
  });
  if (isError || !key) return <LinkIsOver />;
  if (!data) return <CourseSkeleton />;
  return (
    <div className="max-md:[--shared-bottom:calc(4rem+env(safe-area-inset-bottom))]">
      <SharedClasses
        course={data}
        note="The next class shows on your day from now on."
        isBusy={take.isPending || take.isSuccess}
        onTake={(perWeek) => {
          const input = { key, perWeek };
          take.mutate({ ...input, idempotencyKey: keys.keyFor(input) });
        }}
      />
    </div>
  );
}
