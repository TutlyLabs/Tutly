"use client";

import { useId } from "react";

import type { RouterOutputs } from "@/trpc/react";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { cn } from "@tutly/utils";

export type Role = RouterOutputs["people"]["one"]["role"];

export interface PersonDraft {
  name: string;
  username: string;
  email: string;
  role: Role;
}

const ROLES: { role: Role; label: string; text: string }[] = [
  { role: "STUDENT", label: "Student", text: "Learns" },
  { role: "MENTOR", label: "Mentor", text: "Has a group and marks it" },
  { role: "INSTRUCTOR", label: "Instructor", text: "Runs whole courses" },
];

/** Who somebody is, for a new person and for one to change. */
export function PersonFields({
  draft,
  onChange,
  canChangeRole = true,
}: {
  draft: PersonDraft;
  onChange: (draft: PersonDraft) => void;
  canChangeRole?: boolean;
}) {
  const id = useId();
  const field = (
    name: "name" | "username" | "email",
    label: string,
    props?: React.ComponentProps<typeof Input>,
  ) => (
    <div>
      <Label htmlFor={`${id}-${name}`}>{label}</Label>
      <Input
        id={`${id}-${name}`}
        value={draft[name]}
        autoComplete="off"
        onChange={(event) =>
          onChange({ ...draft, [name]: event.currentTarget.value })
        }
        className="mt-2"
        {...props}
      />
    </div>
  );
  return (
    <>
      {field("name", "Name", { required: true, maxLength: 100 })}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("username", "Roll or staff number", {
          required: true,
          minLength: 3,
          maxLength: 30,
        })}
        {field("email", "Email", {
          type: "email",
          placeholder: "If there is one",
        })}
      </div>
      {canChangeRole && (
        <fieldset>
          <legend className="mb-2 text-[0.90625rem] font-semibold">Role</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {ROLES.map(({ role, label, text }) => (
              <label
                key={role}
                className={cn(
                  "bg-soft has-focus-visible:outline-ring cursor-pointer rounded-xl px-4 py-3 leading-[1.4] outline-offset-2 has-focus-visible:outline-2",
                  draft.role === role && "inset-ring-foreground inset-ring-2",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-role`}
                  value={role}
                  checked={draft.role === role}
                  onChange={() => onChange({ ...draft, role })}
                  className="sr-only"
                />
                <b className="block text-[0.9375rem] font-semibold">{label}</b>
                <span className="text-muted-foreground text-small">{text}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </>
  );
}
