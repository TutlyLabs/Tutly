"use client";

import { api } from "@/trpc/react";
import { Globe } from "lucide-react";
import Link from "next/link";
import { useQueryState } from "nuqs";

import { Badge } from "@tutly/ui/badge";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";

import { NativeSelect } from "../_components/NativeSelect";
import { StatusBadge } from "../_components/StatusBadge";

export default function DomainsPage() {
  const [statusFilter, setStatusFilter] = useQueryState("status", {
    defaultValue: "",
  });

  const { data: domains, isLoading } = api.superAdmin.listDomains.useQuery({
    status: (statusFilter as any) || undefined,
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Domains"
        description="Overview of all provisioned domains across organizations."
      />

      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <NativeSelect
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-52"
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PENDING_VERIFICATION">Pending verification</option>
            <option value="FAILED">Failed</option>
            <option value="REMOVED">Removed</option>
          </NativeSelect>
        </div>

        <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
          {isLoading ? (
            <div className="space-y-3 p-4 sm:p-5">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow className="hover:bg-transparent">
                  <TableHead>Domain</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Organization</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {domains?.map((domain) => (
                  <TableRow key={domain.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Globe className="text-muted-foreground size-4" />
                        <span className="font-medium">{domain.domain}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          domain.domainType === "SUBDOMAIN"
                            ? "secondary"
                            : "outline"
                        }
                      >
                        {domain.domainType === "SUBDOMAIN"
                          ? "Subdomain"
                          : "Custom"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/super-admin/organizations/detail?id=${domain.organization.id}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {domain.organization.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={domain.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(domain.createdAt).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
                {domains?.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={5}
                      className="text-muted-foreground h-32 text-center"
                    >
                      No domains found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>
    </div>
  );
}
