"use client";

import dynamic from "next/dynamic";

import { OwnerOnly } from "@/components/own-course/OwnerOnly";

import { CourseSkeleton } from "../_components/student/CourseSkeleton";

const OwnCourse = dynamic(() => import("./_components/OwnCourse"), {
  loading: () => <CourseSkeleton />,
});

export default function Page() {
  return (
    <OwnerOnly>
      <OwnCourse />
    </OwnerOnly>
  );
}
