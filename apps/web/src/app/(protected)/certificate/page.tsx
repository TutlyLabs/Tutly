"use client";

import { Award } from "lucide-react";

import { PageHeaderSkeleton } from "@/components/loader/Skeletons";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import { api } from "@/trpc/react";
import StudentCertificate from "./_components/StudentCertificate";

export default function CertificatePage() {
  const q = api.certificates.getStudentCertificateData.useQuery();
  if (q.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeaderSkeleton />
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Certificates" />
        <Card>
          <EmptyState
            icon={<Award />}
            title="Could not load certificates"
            description="The certificate data failed to load, or you do not have access to it."
          />
        </Card>
      </div>
    );
  }
  const { courses, currentUser } = q.data;
  return (
    <StudentCertificate user={currentUser} data={{ courses, currentUser }} />
  );
}
