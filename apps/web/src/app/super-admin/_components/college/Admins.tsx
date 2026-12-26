"use client";

import { useState } from "react";
import { EllipsisVertical } from "lucide-react";

import { PasswordDialog } from "@/app/(protected)/tutor/manage-users/_components/college/passwords/PasswordDialog";
import { firstName } from "@/lib/first-name";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";

import type { OneCollege } from "../words";
import { AddAdmin } from "./AddAdmin";
import { Ask } from "./Ask";

type Admin = OneCollege["admins"][number];
type Question = { about: "password" | "remove"; admin: Admin };

/** Who runs the college. They see its settings and all of its courses. */
export function Admins({ college }: { college: OneCollege }) {
  const utils = api.useUtils();
  const [isAdding, setAdding] = useState(false);
  const [question, setQuestion] = useState<Question>();
  const [made, setMade] = useState<{ name: string; password: string }>();
  const refresh = () => utils.superAdmin.invalidate();
  const newPassword = api.superAdmin.newAdminPassword.useMutation({
    onSuccess: refresh,
    onError: (error) => toast.failed("make a password", error),
  });
  const remove = api.superAdmin.setAdmin.useMutation({
    onSuccess: refresh,
    onError: (error) => toast.failed("change the role", error),
  });

  const answer = async ({ about, admin: { person } }: Question) => {
    if (about === "remove") {
      await remove.mutateAsync({ userId: person.id, isAdmin: false });
      toast.done(`${firstName(person.name)} is an instructor now`);
    } else {
      const { oneTimePassword } = await newPassword.mutateAsync({
        userId: person.id,
      });
      setMade({ name: person.name, password: oneTimePassword });
    }
    setQuestion(undefined);
  };
  const { admins } = college;

  return (
    <Section
      title="Who runs it"
      className="mt-0"
      aside={
        admins.length > 0 && (
          <SectionAction onClick={() => setAdding(true)}>
            Add an admin
          </SectionAction>
        )
      }
    >
      {admins.length === 0 ? (
        <EmptyState
          thing="speech"
          title="Nobody yet"
          action={<Button onClick={() => setAdding(true)}>Add an admin</Button>}
        >
          An admin sets the college up and sees all of its courses.
        </EmptyState>
      ) : (
        <Rows>
          {admins.map((admin) => {
            const { person, lastHere, isDisabled, hasOwnPassword } = admin;
            return (
              <Row
                key={person.id}
                lead={
                  <PersonAvatar
                    accountId={person.id}
                    src={person.image}
                    size={40}
                  />
                }
                title={person.name}
                facts={[
                  person.username,
                  isDisabled
                    ? "Turned off"
                    : lastHere
                      ? `Last here: ${capital(dayName(lastHere))}`
                      : hasOwnPassword
                        ? "Never here"
                        : "Cannot sign in yet",
                ]}
              >
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`More about ${person.name}`}
                    >
                      <EllipsisVertical />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() => setQuestion({ about: "password", admin })}
                    >
                      New first password
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setQuestion({ about: "remove", admin })}
                    >
                      Make an instructor
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </Row>
            );
          })}
        </Rows>
      )}
      <AddAdmin
        college={college}
        isOpen={isAdding}
        onClose={() => setAdding(false)}
        onMade={setMade}
      />
      {question && (
        <Ask
          {...wordsFor(question, admins.length)}
          isBusy={newPassword.isPending || remove.isPending}
          onYes={() => void answer(question).catch(() => undefined)}
          onClose={() => setQuestion(undefined)}
        />
      )}
      {made && (
        <PasswordDialog
          title={`A first password for ${firstName(made.name)}`}
          name={made.name}
          password={made.password}
          onClose={() => setMade(undefined)}
        />
      )}
    </Section>
  );
}

function wordsFor({ about, admin }: Question, count: number) {
  const name = firstName(admin.person.name);
  return about === "password"
    ? {
        title: `A new password for ${name}?`,
        text: "The old one stops working, and every device is signed out.",
        yes: "Make one",
      }
    : {
        title: `Make ${name} an instructor?`,
        text:
          count === 1
            ? "Then nobody runs this college. Their own courses stay."
            : "They no longer have the settings of the college. Their own courses stay.",
        yes: "Make an instructor",
      };
}
