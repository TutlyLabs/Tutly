"use client";

import { worksWithStudents } from "@tutly/auth/roles";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { NotForYou } from "@/components/states/NotForYou";
import PageLoader from "@/components/loader/PageLoader";

export default function TutorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isPending } = useAuthSession();
  if (isPending || !user) return <PageLoader />;
  if (!worksWithStudents(user.role)) return <NotForYou />;
  return <div>{children}</div>;
}
