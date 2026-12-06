"use client";

import { api } from "@/trpc/react";
import { StatusBadge } from "../../_components/StatusBadge";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  Copy,
  Globe,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";

import { NativeSelect } from "../../_components/NativeSelect";
import { Card } from "@tutly/ui/card";

export default function OrganizationDetailPage() {
  const orgId = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const utils = api.useUtils();

  const { data: org, isLoading } = api.superAdmin.getOrganization.useQuery({
    orgId,
  });

  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState<Record<string, string>>({});

  const updateOrg = api.superAdmin.updateOrganization.useMutation({
    onSuccess: () => {
      toast.success("Organization updated");
      setEditing(false);
      utils.superAdmin.getOrganization.invalidate({ orgId });
    },
    onError: (err) => toast.error(err.message),
  });

  // Domain management
  const [showSubdomainForm, setShowSubdomainForm] = useState(false);
  const [newSubdomain, setNewSubdomain] = useState("");
  const [showCustomDomainForm, setShowCustomDomainForm] = useState(false);
  const [newCustomDomain, setNewCustomDomain] = useState("");

  const provisionSubdomain = api.superAdmin.provisionSubdomain.useMutation({
    onSuccess: () => {
      toast.success("Subdomain provisioned!");
      setShowSubdomainForm(false);
      setNewSubdomain("");
      utils.superAdmin.getOrganization.invalidate({ orgId });
    },
    onError: (err) => toast.error(err.message),
  });

  const addCustomDomain = api.superAdmin.addCustomDomain.useMutation({
    onSuccess: () => {
      toast.success("Custom domain added — verify DNS to activate.");
      setShowCustomDomainForm(false);
      setNewCustomDomain("");
      utils.superAdmin.getOrganization.invalidate({ orgId });
    },
    onError: (err) => toast.error(err.message),
  });

  const verifyDomain = api.superAdmin.verifyDomain.useMutation({
    onSuccess: (result) => {
      if (result.verified) {
        toast.success("Domain verified and activated!");
      } else {
        toast.error("DNS not yet configured. Please check your records.");
      }
      utils.superAdmin.getOrganization.invalidate({ orgId });
    },
    onError: (err) => toast.error(err.message),
  });

  const removeDomain = api.superAdmin.removeDomain.useMutation({
    onSuccess: () => {
      toast.success("Domain removed");
      utils.superAdmin.getOrganization.invalidate({ orgId });
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-40" />
        </div>
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    );
  }

  if (!org) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Organization" />
        <Card>
          <EmptyState
            icon={<Building2 />}
            title="Organization not found"
            description="It may have been removed, or the link is incorrect."
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.back()}
          className="text-muted-foreground -ml-2.5 self-start"
        >
          <ArrowLeft />
          Back
        </Button>
        <PageHeader
          title={org.name}
          actions={
            <>
              <Button variant="outline" asChild>
                <Link href={`/super-admin/users?orgId=${org.id}`}>
                  View users
                </Link>
              </Button>
              {editing && (
                <Button variant="outline" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              )}
              <Button
                onClick={() => {
                  if (editing) {
                    updateOrg.mutate({ orgId, ...editData } as any);
                  } else {
                    setEditData({
                      name: org.name,
                      description: org.description || "",
                      contactEmail: org.contactEmail || "",
                      contactPhone: org.contactPhone || "",
                      website: org.website || "",
                      status: org.status,
                    });
                    setEditing(true);
                  }
                }}
              >
                {editing ? "Save changes" : "Edit"}
              </Button>
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <code className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono text-xs">
              {org.orgCode}
            </code>
            <StatusBadge status={org.status} />
            <span className="text-muted-foreground text-sm tabular-nums">
              {org._count.users} users
            </span>
          </div>
        </PageHeader>
      </div>

      <div className="bg-card rounded-xl border p-4 shadow-xs sm:p-5">
        <h2 className="mb-4 text-base font-semibold">Details</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {editing ? (
            <>
              <EditField
                label="Name"
                value={editData.name || ""}
                onChange={(v) => setEditData({ ...editData, name: v })}
              />
              <EditField
                label="Status"
                value={editData.status || ""}
                onChange={(v) => setEditData({ ...editData, status: v })}
                type="select"
                options={["PENDING", "ACTIVE", "SUSPENDED", "ARCHIVED"]}
              />
              <EditField
                label="Contact email"
                value={editData.contactEmail || ""}
                onChange={(v) => setEditData({ ...editData, contactEmail: v })}
              />
              <EditField
                label="Contact phone"
                value={editData.contactPhone || ""}
                onChange={(v) => setEditData({ ...editData, contactPhone: v })}
              />
              <div className="sm:col-span-2">
                <EditField
                  label="Description"
                  value={editData.description || ""}
                  onChange={(v) => setEditData({ ...editData, description: v })}
                />
              </div>
              <EditField
                label="Website"
                value={editData.website || ""}
                onChange={(v) => setEditData({ ...editData, website: v })}
              />
            </>
          ) : (
            <>
              <DetailField label="Name" value={org.name} />
              <DetailField label="Org code" value={org.orgCode} />
              <DetailField label="Contact email" value={org.contactEmail} />
              <DetailField label="Contact phone" value={org.contactPhone} />
              <DetailField label="Description" value={org.description} />
              <DetailField label="Website" value={org.website} />
              <DetailField
                label="Created"
                value={new Date(org.createdAt).toLocaleDateString()}
              />
            </>
          )}
        </div>
      </div>

      <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Globe className="text-muted-foreground size-4" />
            <h2 className="text-base font-semibold">Domains</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowSubdomainForm(true)}
            >
              <Plus />
              Subdomain
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCustomDomainForm(true)}
            >
              <Plus />
              Custom domain
            </Button>
          </div>
        </div>

        {showSubdomainForm && (
          <div className="bg-muted/50 border-b px-4 py-4 sm:px-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                provisionSubdomain.mutate({ orgId, subdomain: newSubdomain });
              }}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-2">
                <Label htmlFor="new-subdomain">Subdomain</Label>
                <div className="flex items-center">
                  <Input
                    id="new-subdomain"
                    type="text"
                    value={newSubdomain}
                    onChange={(e) =>
                      setNewSubdomain(
                        e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                      )
                    }
                    placeholder="acme"
                    className="bg-background rounded-r-none focus-visible:z-10"
                  />
                  <span className="text-muted-foreground bg-muted border-input flex h-9 items-center rounded-r-md border border-l-0 px-3 text-sm">
                    .tutly.in
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowSubdomainForm(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={!newSubdomain || provisionSubdomain.isPending}
                >
                  {provisionSubdomain.isPending
                    ? "Provisioning..."
                    : "Provision"}
                </Button>
              </div>
            </form>
          </div>
        )}

        {showCustomDomainForm && (
          <div className="bg-muted/50 border-b px-4 py-4 sm:px-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCustomDomain.mutate({ orgId, domain: newCustomDomain });
              }}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-2">
                <Label htmlFor="new-custom-domain">Custom domain</Label>
                <Input
                  id="new-custom-domain"
                  type="text"
                  value={newCustomDomain}
                  onChange={(e) => setNewCustomDomain(e.target.value)}
                  placeholder="learn.acme.com"
                  className="bg-background"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCustomDomainForm(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={!newCustomDomain || addCustomDomain.isPending}
                >
                  {addCustomDomain.isPending ? "Adding..." : "Add domain"}
                </Button>
              </div>
            </form>
          </div>
        )}

        <div className="divide-border divide-y">
          {org.domains.length === 0 && (
            <EmptyState
              icon={<Globe />}
              title="No domains configured"
              description="Add a subdomain or custom domain above."
            />
          )}
          {org.domains.map((domain) => (
            <div key={domain.id} className="px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Globe className="text-muted-foreground size-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {domain.domain}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {domain.domainType === "SUBDOMAIN"
                        ? "Subdomain"
                        : "Custom domain"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={domain.status} />
                  {domain.status === "PENDING_VERIFICATION" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        verifyDomain.mutate({ domainId: domain.id })
                      }
                      disabled={verifyDomain.isPending}
                    >
                      <RefreshCw
                        className={verifyDomain.isPending ? "animate-spin" : ""}
                      />
                      Verify
                    </Button>
                  )}
                  {domain.status !== "REMOVED" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${domain.domain}`}
                      onClick={() => {
                        if (
                          confirm(
                            `Remove ${domain.domain}? This will delete the DNS record.`,
                          )
                        ) {
                          removeDomain.mutate({ domainId: domain.id });
                        }
                      }}
                      className="text-muted-foreground hover:bg-destructive/12 hover:text-destructive size-8"
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </div>

              {domain.domainType === "CUSTOM" &&
                domain.status === "PENDING_VERIFICATION" &&
                domain.cnameTarget && (
                  <div className="bg-warning/12 border-warning/30 mt-3 rounded-lg border p-4">
                    <p className="text-warning text-sm font-medium">
                      DNS configuration required
                    </p>
                    <p className="text-muted-foreground mt-1 mb-3 text-xs">
                      Add this record to your DNS provider:
                    </p>
                    <div className="bg-card overflow-x-auto rounded-md border">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-muted/50 text-muted-foreground border-b">
                            <th className="px-3 py-1.5 text-left font-medium">
                              Type
                            </th>
                            <th className="px-3 py-1.5 text-left font-medium">
                              Name
                            </th>
                            <th className="px-3 py-1.5 text-left font-medium">
                              Value
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="px-3 py-2">CNAME</td>
                            <td className="px-3 py-2 font-mono">
                              {domain.domain.split(".")[0]}
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1">
                                <code className="font-mono">
                                  {domain.cnameTarget}
                                </code>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Copy CNAME value"
                                  onClick={() => {
                                    navigator.clipboard.writeText(
                                      domain.cnameTarget!,
                                    );
                                    toast.success("Copied!");
                                  }}
                                  className="text-muted-foreground size-6"
                                >
                                  <Copy className="size-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DetailField({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="min-w-0">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <p className="mt-0.5 text-sm break-words">{value || "—"}</p>
    </div>
  );
}

function EditField({
  label,
  value,
  onChange,
  type = "text",
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: "text" | "select";
  options?: string[];
}) {
  const id = useId();

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {type === "select" && options ? (
        <NativeSelect
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </NativeSelect>
      ) : (
        <Input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
