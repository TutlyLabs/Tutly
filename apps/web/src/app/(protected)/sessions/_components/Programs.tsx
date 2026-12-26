"use client";

import { Bot } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";

import { dayName } from "@/lib/when";
import { api } from "@/trpc/react";

/** Nothing for most people, who have never let another program in. */
export function Programs({ isViewing }: { isViewing: boolean }) {
  const utils = api.useUtils();
  const { data: programs } = api.oauth.programs.useQuery();
  const remove = api.oauth.removeProgram.useMutation({
    onSuccess: () => utils.oauth.programs.invalidate(),
    onError: (error) => toast.failed("remove the program", error),
  });
  if (!programs?.length) return null;

  return (
    <Section title="Programs that use your Tutly">
      <Rows>
        {programs.map(({ clientId, name, createdAt }) => {
          const title = name ?? "Another program";
          return (
            <Row
              key={clientId}
              lead={
                <RowMark>
                  <Bot />
                </RowMark>
              }
              title={title}
              facts={`Since ${dayName(createdAt)}`}
            >
              {!isViewing && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={remove.isPending}
                  aria-label={`Remove ${title}`}
                  onClick={() => remove.mutate({ clientId })}
                >
                  Remove
                </Button>
              )}
            </Row>
          );
        })}
      </Rows>
    </Section>
  );
}
