"use client";

import { useId, useState } from "react";

import { TextField } from "@/components/auth/fields";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Label } from "@tutly/ui/label";
import { Section } from "@tutly/ui/section";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { toast } from "@tutly/ui/toast";

import { STATUS, STATUSES, type OneCollege, type Status } from "../words";

export function Details({ college }: { college: OneCollege }) {
  const id = useId();
  const utils = api.useUtils();
  const [status, setStatus] = useState<Status>(college.status);
  const [problem, setProblem] = useState<{ name?: string; office?: string }>(
    {},
  );
  const save = api.superAdmin.updateOrganization.useMutation({
    onSuccess: async () => {
      toast.saved("College");
      await utils.superAdmin.invalidate();
    },
    onError: (error) => toast.failed("save the college", error),
  });

  return (
    <Section title="Details" className="max-w-160">
      <form
        noValidate
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          const [name = "", office = "", phone = "", website = ""] = [
            "college",
            "office",
            "phone",
            "website",
          ].map((key) => String(values.get(key) ?? "").trim());
          const wrong = {
            name: name ? undefined : "Type the name of the college.",
            office:
              office && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(office)
                ? "This is not an email address."
                : undefined,
          };
          setProblem(wrong);
          if (wrong.name ?? wrong.office) return;
          save.mutate({
            orgId: college.id,
            name,
            contactEmail: office || null,
            contactPhone: phone || null,
            website: website || null,
            status,
          });
        }}
      >
        <TextField
          label="Name"
          name="college"
          autoComplete="off"
          defaultValue={college.name}
          maxLength={80}
          note={`The code is ${college.orgCode}.`}
          problem={problem.name}
        />
        <TextField
          label="Office"
          name="office"
          type="email"
          autoComplete="off"
          defaultValue={college.contactEmail ?? ""}
          maxLength={200}
          note="The email address for people who cannot sign in."
          problem={problem.office}
        />
        <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
          <TextField
            label="Phone"
            name="phone"
            autoComplete="off"
            defaultValue={college.contactPhone ?? ""}
            maxLength={40}
          />
          <TextField
            label="Website"
            name="website"
            autoComplete="off"
            defaultValue={college.website ?? ""}
            maxLength={200}
          />
        </div>
        <div>
          <Label htmlFor={`${id}-status`}>State</Label>
          <Select
            value={status}
            onValueChange={(value) => setStatus(value as Status)}
          >
            <SelectTrigger id={`${id}-status`} className="mt-2 w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((each) => (
                <SelectItem key={each} value={each}>
                  {STATUS[each]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-small mt-2">
            Paused and closed take the name off the sign-in page. People can
            still sign in.
          </p>
        </div>
        <Button type="submit" className="w-fit" disabled={save.isPending}>
          Save
        </Button>
      </form>
    </Section>
  );
}
