"use client";

import { runsCourses } from "@tutly/auth/roles";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { FullPageSpinnerSkeleton } from "@/components/loader/Skeletons";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@tutly/ui/sheet";
import { useIsMobile } from "@tutly/hooks";
import { PageLayout } from "@/components/PageLayout";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";

import ClassSidebar from "./_components/classSidebar";
import { ClassSkeleton } from "./_components/student/ClassSkeleton";

const Class = dynamic(() => import("./_components/Class"));
const StudentClass = dynamic(
  () => import("./_components/student/StudentClass"),
  { loading: () => <ClassSkeleton /> },
);
const StaffClass = dynamic(() => import("./_components/staff/StaffClass"), {
  loading: () => <ClassSkeleton />,
});

export default function ClassPage() {
  const { user } = useAuthSession();
  const sp = useSearchParams();
  const id = sp.get("id");
  const classId = sp.get("classId");
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  const look = useLook();

  const { mutate: openClass } = api.classPage.open.useMutation();
  const isSignedIn = Boolean(user);
  useEffect(() => {
    if (isSignedIn && classId) openClass({ classId });
  }, [isSignedIn, classId, openClass]);

  if (!user) return <FullPageSpinnerSkeleton />;
  if (!id || !classId) return <Navigate to="/courses" />;

  if (look === "new") {
    const Page = user.role === "STUDENT" ? StudentClass : StaffClass;
    return <Page key={classId} user={user} courseId={id} classId={classId} />;
  }

  const isCourseAdmin = runsCourses(user.role);

  return (
    <PageLayout forceClose className="!p-0">
      <div className="flex h-[calc(100vh-3.5rem)] w-full overflow-hidden sm:h-[calc(100vh-4rem)]">
        {!isMobile && (
          <ClassSidebar
            courseId={id}
            title="Assignments"
            currentUser={user}
            isCourseAdmin={isCourseAdmin}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto">
            <div className="w-full p-4 pb-[calc(env(safe-area-inset-bottom)+88px)] sm:p-6 lg:px-8 xl:px-10">
              <Class
                key={classId}
                courseId={id}
                classId={classId}
                currentUser={user}
                onOpenClassMenu={
                  isMobile ? () => setSheetOpen(true) : undefined
                }
              />
            </div>
          </div>
        </div>
      </div>

      {isMobile && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="left"
            className="flex w-[85%] flex-col gap-0 p-0 sm:max-w-sm"
          >
            <SheetHeader className="border-b px-4 py-3">
              <SheetTitle className="text-base">Classes</SheetTitle>
            </SheetHeader>
            <div className="flex-1 overflow-hidden">
              <ClassSidebar
                courseId={id}
                title="Assignments"
                currentUser={user}
                isCourseAdmin={isCourseAdmin}
                mobileFull
              />
            </div>
          </SheetContent>
        </Sheet>
      )}
    </PageLayout>
  );
}
