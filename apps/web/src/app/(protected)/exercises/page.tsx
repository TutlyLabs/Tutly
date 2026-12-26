"use client";

import dynamic from "next/dynamic";

import { useAuthSession } from "@/components/auth/ProtectedShell";

import { PracticeSkeleton } from "./_components/PracticeSkeleton";

const PracticePage = dynamic(() => import("./_components/PracticePage"), {
  loading: () => <PracticeSkeleton />,
});

export default function ExercisesPage() {
  const { user } = useAuthSession();
  return user ? (
    <PracticePage
      isStudent={user.role === "STUDENT"}
      mayWrite={user.role === "INSTRUCTOR" || user.role === "ADMIN"}
    />
  ) : (
    <PracticeSkeleton />
  );
}
