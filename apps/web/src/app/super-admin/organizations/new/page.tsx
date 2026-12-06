"use client";

import { api } from "@/trpc/react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { PageHeader } from "@tutly/ui/page-header";
import { Textarea } from "@tutly/ui/textarea";

import { NativeSelect } from "../../_components/NativeSelect";

export default function NewOrganizationPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    name: "",
    orgCode: "",
    description: "",
    contactEmail: "",
    contactPhone: "",
    website: "",
    subdomain: "",
    status: "PENDING" as const,
  });

  const createOrg = api.superAdmin.createOrganization.useMutation({
    onSuccess: (data) => {
      toast.success("Organization created successfully!");
      router.push(`/super-admin/organizations/detail?id=${data.id}`);
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createOrg.mutate({
      ...formData,
      subdomain: formData.subdomain || undefined,
      contactEmail: formData.contactEmail || undefined,
      contactPhone: formData.contactPhone || undefined,
      website: formData.website || undefined,
      description: formData.description || undefined,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="New organization"
        description="Onboard a new organization to the platform."
      />

      <form
        onSubmit={handleSubmit}
        className="bg-card w-full max-w-2xl space-y-4 rounded-xl border p-4 shadow-xs sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="Organization name *"
            value={formData.name}
            onChange={(v) => setFormData({ ...formData, name: v })}
            required
          />
          <FormField
            label="Org code *"
            value={formData.orgCode}
            onChange={(v) =>
              setFormData({ ...formData, orgCode: v.toUpperCase() })
            }
            placeholder="e.g. ACME"
            required
          />
        </div>

        <FormField
          label="Description"
          value={formData.description}
          onChange={(v) => setFormData({ ...formData, description: v })}
          multiline
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="Contact email"
            type="email"
            value={formData.contactEmail}
            onChange={(v) => setFormData({ ...formData, contactEmail: v })}
          />
          <FormField
            label="Contact phone"
            value={formData.contactPhone}
            onChange={(v) => setFormData({ ...formData, contactPhone: v })}
          />
        </div>

        <FormField
          label="Website"
          value={formData.website}
          onChange={(v) => setFormData({ ...formData, website: v })}
          placeholder="https://example.com"
        />

        <FormField
          label="Subdomain"
          value={formData.subdomain}
          onChange={(v) =>
            setFormData({
              ...formData,
              subdomain: v.toLowerCase().replace(/[^a-z0-9-]/g, ""),
            })
          }
          placeholder="acme"
          hint="Will be accessible at acme.tutly.in (can be set later)"
        />

        <div className="space-y-2">
          <Label htmlFor="org-initial-status">Initial status</Label>
          <NativeSelect
            id="org-initial-status"
            value={formData.status}
            onChange={(e) =>
              setFormData({ ...formData, status: e.target.value as any })
            }
          >
            <option value="PENDING">Pending</option>
            <option value="ACTIVE">Active</option>
          </NativeSelect>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={createOrg.isPending}>
            {createOrg.isPending ? "Creating..." : "Create organization"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function FormField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  multiline,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  hint?: string;
}) {
  const id = useId();

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <Textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          rows={3}
        />
      ) : (
        <Input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
        />
      )}
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}
