"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { TextField } from "@/components/auth/fields";
import { useHeading } from "@/components/shell/heading";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { toast } from "@tutly/ui/toast";

import { collegeHref, COLLEGES } from "../../_components/words";

/** Only what a college needs to exist. The rest is on its own page. */
export default function NewCollegePage() {
  useHeading("Add a college", COLLEGES);
  const router = useRouter();
  const utils = api.useUtils();
  const [problem, setProblem] = useState<{
    name?: string;
    code?: string;
    office?: string;
  }>({});
  const add = api.superAdmin.createOrganization.useMutation({
    onSuccess: ({ id }) => {
      void utils.superAdmin.invalidate();
      router.push(collegeHref(id));
    },
    onError: (error) => {
      if (error.data?.code === "CONFLICT")
        setProblem({ code: "Another college has this code." });
      else toast.failed("add the college", error);
    },
  });

  return (
    <form
      noValidate
      className="mx-auto grid max-w-[73.5rem] gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const [name = "", orgCode = "", contactEmail = ""] = [
          "college",
          "code",
          "office",
        ].map((key) => String(values.get(key) ?? "").trim());
        const wrong = {
          name: name ? undefined : "Type the name of the college.",
          code: orgCode ? undefined : "Type a short code.",
          office:
            contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
              ? "This is not an email address."
              : undefined,
        };
        setProblem(wrong);
        if (wrong.name ?? wrong.code ?? wrong.office) return;
        add.mutate({
          name,
          orgCode,
          contactEmail: contactEmail || undefined,
          status: "ACTIVE",
        });
      }}
    >
      <div className="grid max-w-160 gap-6">
        <TextField
          label="Name"
          name="college"
          autoComplete="off"
          maxLength={80}
          problem={problem.name}
        />
        <TextField
          label="Code"
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={20}
          className="uppercase"
          note="A few letters that only this college has. It cannot be changed later."
          problem={problem.code}
        />
        <TextField
          label="Office"
          name="office"
          type="email"
          autoComplete="off"
          maxLength={200}
          note="The email address for people who cannot sign in, if there is one."
          problem={problem.office}
        />
        <Button type="submit" className="w-fit" disabled={add.isPending}>
          Add
        </Button>
      </div>
    </form>
  );
}
