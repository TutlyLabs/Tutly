"use client";

import { useRouter } from "next/navigation";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { SharedClasses } from "@/components/own-course/SharedClasses";
import { sharedCourseHref } from "@/lib/own-course/hrefs";
import { keepInvite } from "@/lib/planner/invite";

/** Watched without an account. The button leads into the app, and back to it. */
export function SharedCourse({
  linkKey,
  course,
}: {
  linkKey: string;
  course: React.ComponentProps<typeof SharedClasses>["course"];
}) {
  const router = useRouter();
  const { user } = useAuthSession();
  return (
    <SharedClasses
      course={course}
      note={
        user
          ? "It opens in your Tutly."
          : "Free. You need an account, that takes a minute."
      }
      onTake={() => {
        if (user) return router.push(sharedCourseHref(linkKey));
        keepInvite({ thing: "course", key: linkKey });
        router.push("/sign-in");
      }}
    />
  );
}
