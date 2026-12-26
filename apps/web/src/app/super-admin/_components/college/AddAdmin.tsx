"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";

import { TextField } from "@/components/auth/fields";
import { SearchBox } from "@/components/teach/SearchBox";
import { firstName } from "@/lib/first-name";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";

import { ROLE, type OneCollege } from "../words";

const WAYS = [
  { name: "here", label: "From the college" },
  { name: "new", label: "Somebody new" },
] as const;
type Way = (typeof WAYS)[number]["name"];
type Made = (made: { name: string; password: string }) => void;

export function AddAdmin({
  college,
  isOpen,
  onClose,
  onMade,
}: {
  college: OneCollege;
  isOpen: boolean;
  onClose: () => void;
  onMade: Made;
}) {
  const hasStaff =
    (college.people.INSTRUCTOR ?? 0) + (college.people.MENTOR ?? 0) > 0;
  const [chosen, setWay] = useState<Way>();
  const way = chosen ?? (hasStaff ? "here" : "new");
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add an admin</DialogTitle>
          <DialogDescription>
            An admin has the settings of {college.name} and all of its courses.
          </DialogDescription>
        </DialogHeader>
        {hasStaff && (
          <TabRow<Way>
            quiet
            label="Who"
            tabs={WAYS}
            value={way}
            onChange={setWay}
          />
        )}
        {way === "here" ? (
          <Choose college={college} onDone={onClose} />
        ) : (
          <SomebodyNew
            college={college}
            onMade={(made) => {
              onClose();
              onMade(made);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

const SHOWN = 6;

function Choose({
  college,
  onDone,
}: {
  college: OneCollege;
  onDone: () => void;
}) {
  const utils = api.useUtils();
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const { data, isError, refetch } = api.superAdmin.listStaff.useQuery(
    { orgId: college.id, search: search || undefined, limit: SHOWN },
    { placeholderData: keepPreviousData },
  );
  const choose = api.superAdmin.setAdmin.useMutation({
    onSuccess: () => utils.superAdmin.invalidate(),
    onError: (error) => toast.failed("change the role", error),
  });
  return (
    <div>
      <SearchBox
        label="Name or number"
        value={text}
        onChange={setText}
        className="mb-1"
      />
      {!data ? (
        isError && <LoadError onRetry={() => void refetch()} />
      ) : data.length === 0 ? (
        <p className="text-muted-foreground py-4">
          No instructor or mentor is called that.
        </p>
      ) : (
        <Rows>
          {data.map(({ person, role }) => (
            <Row
              key={person.id}
              className="py-2.5 md:gap-3"
              lead={
                <PersonAvatar
                  accountId={person.id}
                  src={person.image}
                  size={36}
                />
              }
              title={person.name}
              facts={[person.username, ROLE[role]]}
            >
              <Button
                variant="secondary"
                size="sm"
                disabled={choose.isPending}
                aria-label={`Choose ${person.name}`}
                onClick={() =>
                  choose.mutate(
                    { userId: person.id, isAdmin: true },
                    {
                      onSuccess: () => {
                        toast.done(`${firstName(person.name)} is an admin now`);
                        onDone();
                      },
                    },
                  )
                }
              >
                Choose
              </Button>
            </Row>
          ))}
        </Rows>
      )}
    </div>
  );
}

function SomebodyNew({
  college,
  onMade,
}: {
  college: OneCollege;
  onMade: Made;
}) {
  const utils = api.useUtils();
  const [problem, setProblem] = useState<string>();
  const add = api.superAdmin.addAdmin.useMutation({
    onSuccess: () => utils.superAdmin.invalidate(),
    onError: (error) =>
      error.data?.code === "CONFLICT"
        ? setProblem(error.message)
        : toast.failed("add this person", error),
  });
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const [name = "", username = "", email = ""] = [
          "name",
          "number",
          "email",
        ].map((key) => String(values.get(key) ?? "").trim());
        if (!name || !username) {
          setProblem("Type a name and a staff number.");
          return;
        }
        setProblem(undefined);
        add.mutate(
          { orgId: college.id, person: { name, username, email } },
          {
            onSuccess: ({ oneTimePassword }) =>
              onMade({ name, password: oneTimePassword }),
          },
        );
      }}
    >
      <TextField label="Name" name="name" autoComplete="off" maxLength={100} />
      <TextField
        label="Staff number"
        name="number"
        autoComplete="off"
        autoCapitalize="characters"
        maxLength={30}
        note="They sign in with it."
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="off"
        maxLength={200}
        note="If there is one. Then they can also sign in with it."
      />
      {problem && (
        <p role="alert" className="text-danger text-small">
          {problem}
        </p>
      )}
      <Button type="submit" className="w-fit" disabled={add.isPending}>
        Add
      </Button>
    </form>
  );
}
