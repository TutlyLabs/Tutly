"use client";

import dynamic from "next/dynamic";

import { OwnerOnly } from "@/components/own-course/OwnerOnly";

import { CourseSkeleton } from "../../_components/student/CourseSkeleton";

const TakeCourse = dynamic(() => import("../_components/TakeCourse"), {
  loading: () => <CourseSkeleton />,
});

export default function Page() {
  return (
    <OwnerOnly>
      <TakeCourse />
    </OwnerOnly>
  );
}
