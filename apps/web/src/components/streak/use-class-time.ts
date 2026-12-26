"use client";

import { useEffect } from "react";

import { useFeatures } from "@/lib/use-feature";
import { api } from "@/trpc/react";

const EVERY_MS = 60_000;

/**
 * Says once a minute that a class page is open and in view. The server measures
 * the time itself, so more calls would not count for more.
 */
export function useClassTime({
  courseId,
  classId,
}: {
  courseId: string;
  classId: string;
}) {
  const { hasIn } = useFeatures();
  const isOn =
    hasIn(courseId, "engagement.points") ||
    hasIn(courseId, "engagement.streak");
  const { mutate } = api.engagement.classOpen.useMutation({
    // The next minute tries again.
    onError: () => undefined,
  });
  useEffect(() => {
    if (!isOn) return;
    const tell = () => {
      if (!document.hidden) mutate({ classId });
    };
    tell();
    const timer = setInterval(tell, EVERY_MS);
    return () => clearInterval(timer);
  }, [isOn, classId, mutate]);
}
