"use client";

import dynamic from "next/dynamic";

import { OwnerOnly } from "@/components/own-course/OwnerOnly";

import { CourseSkeleton } from "../../_components/student/CourseSkeleton";

const NewCourse = dynamic(() => import("../_components/NewCourse"), {
  loading: () => <CourseSkeleton />,
});

export default function Page() {
  return (
    <OwnerOnly>
      <NewCourse />
    </OwnerOnly>
  );
}
