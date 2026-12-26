"use client";

import { Fragment, useState } from "react";
import { Copy, Globe } from "lucide-react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";

import { ADDRESS_STATUS, type Address, type OneCollege } from "../words";
import { AddAddress } from "./AddAddress";
import { Ask } from "./Ask";

export function Addresses({ college }: { college: OneCollege }) {
  const utils = api.useUtils();
  const [isAdding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState<Address>();
  const refresh = () => utils.superAdmin.invalidate();
  const look = api.superAdmin.verifyDomain.useMutation({
    onSuccess: async ({ verified }) => {
      if (verified) toast.done("The address works now");
      else toast.check("The record is not there yet");
      await refresh();
    },
    onError: (error) => toast.failed("look for the record", error),
  });
  const remove = api.superAdmin.removeDomain.useMutation({
    onSuccess: async () => {
      toast.deleted("address");
      setLeaving(undefined);
      await refresh();
    },
    onError: (error) => toast.failed("delete the address", error),
  });
  const { domains } = college;

  return (
    <Section
      title="Addresses"
      aside={
        domains.length > 0 && (
          <SectionAction onClick={() => setAdding(true)}>
            Add an address
          </SectionAction>
        )
      }
    >
      {domains.length === 0 ? (
        <EmptyState
          thing="memo"
          title="No own address"
          action={
            <Button variant="secondary" onClick={() => setAdding(true)}>
              Add an address
            </Button>
          }
        >
          At its own address the sign-in page shows the name and the logo of the
          college.
        </EmptyState>
      ) : (
        <Rows>
          {domains.map((address) => {
            const isWaiting =
              address.domainType === "CUSTOM" && address.status !== "ACTIVE";
            return (
              <Fragment key={address.id}>
                <Row
                  className={isWaiting ? "border-b-0!" : undefined}
                  lead={
                    <RowMark>
                      <Globe />
                    </RowMark>
                  }
                  title={address.domain}
                  facts={ADDRESS_STATUS[address.status]}
                >
                  <div className="flex shrink-0 gap-2 max-sm:flex-col">
                    {isWaiting && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={look.isPending}
                        onClick={() => look.mutate({ domainId: address.id })}
                      >
                        Look again
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${address.domain}`}
                      onClick={() => setLeaving(address)}
                    >
                      Delete
                    </Button>
                  </div>
                </Row>
                {isWaiting && address.cnameTarget && (
                  <li className="border-t-0! pb-4 md:pl-13.5">
                    <DnsRecord
                      name={address.domain.split(".")[0]!}
                      value={address.cnameTarget}
                    />
                  </li>
                )}
              </Fragment>
            );
          })}
        </Rows>
      )}
      <AddAddress
        orgId={college.id}
        isOpen={isAdding}
        onClose={() => setAdding(false)}
      />
      {leaving && (
        <Ask
          isDangerous
          title={`Delete ${leaving.domain}?`}
          text="Whoever uses this address does not reach Tutly there any more."
          yes="Delete"
          isBusy={remove.isPending}
          onYes={() => remove.mutate({ domainId: leaving.id })}
          onClose={() => setLeaving(undefined)}
        />
      )}
    </Section>
  );
}

/** What the person who looks after the website of the college has to add. */
function DnsRecord({ name, value }: { name: string; value: string }) {
  const record = [
    ["Type", "CNAME"],
    ["Name", name],
    ["Value", value],
  ];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        record.map(([name, value]) => `${name}: ${value}`).join("\n"),
      );
      toast.copied("record");
    } catch (error) {
      toast.failed("copy it", error);
    }
  };
  return (
    <div className="bg-soft flex max-w-110 items-start justify-between gap-3 rounded-xl px-4 py-3">
      <dl className="text-small grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {record.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="font-mono break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Copy the record"
        onClick={() => void copy()}
      >
        <Copy />
      </Button>
    </div>
  );
}
