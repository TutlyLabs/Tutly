"use client";

import { worksWithStudents } from "@tutly/auth/roles";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import NoDataFound from "@/components/NoDataFound";
import PageLoader from "@/components/loader/PageLoader";

export default function TutorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isPending } = useAuthSession();
  if (isPending || !user) return <PageLoader />;
  if (!worksWithStudents(user.role)) return <NoDataFound message="Not found" />;
  return <div>{children}</div>;
}
