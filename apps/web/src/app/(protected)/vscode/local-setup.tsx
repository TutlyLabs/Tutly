"use client";

import Link from "next/link";
import { ChevronLeft, Copy } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";

import { setupCommandsFor, useLocalServer } from "./use-local-server";

interface Props {
  assignmentId?: string;
  assignmentName?: string;
  userId: string;
  onComplete: () => void;
}

const UPDATE = [
  { command: "npm install -g tutly@latest", label: "Get the new version" },
  { command: "npx tutly playground", label: "Start it again" },
];

/** The way from the terminal to the editor, one line at a time. */
export function LocalSetup({
  assignmentId,
  assignmentName,
  userId,
  onComplete,
}: Props) {
  const back = assignmentId
    ? `/assignments/detail?id=${assignmentId}`
    : "/playgrounds";
  return (
    <div className="bg-background text-foreground absolute inset-0 z-45 overflow-y-auto">
      <header className="flex h-14 items-center gap-1 pr-4 pl-1.5 md:pl-3">
        <Link
          href={back}
          aria-label="Back"
          className="hover:bg-soft grid size-10 place-items-center rounded-full transition-colors duration-150"
        >
          <ChevronLeft className="size-5.5" />
        </Link>
        <h1 className="truncate text-[1.0625rem] font-semibold tracking-[-0.015em]">
          {assignmentName ?? "Your own computer"}
        </h1>
      </header>
      <div className="px-4 md:hidden">
        <EmptyPage
          thing="memo"
          title="This needs a computer"
          action={
            <Button asChild>
              <Link href={back}>Back</Link>
            </Button>
          }
        >
          The code of this one is on your own disk, and a terminal opens it.
        </EmptyPage>
      </div>
      <div className="mx-auto max-w-[40rem] px-6 pt-8 pb-12 max-md:hidden">
        <Steps
          assignmentId={assignmentId}
          userId={userId}
          onComplete={onComplete}
        />
      </div>
    </div>
  );
}

function Steps({
  assignmentId,
  userId,
  onComplete,
}: Omit<Props, "assignmentName">) {
  const server = useLocalServer({ assignmentId, userId });
  const { isConnected, connectedDirectory, updateAvailable } = server;
  if (isConnected)
    return (
      <Panel className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-item">Connected</p>
          <p className="text-muted-foreground text-small truncate font-mono">
            {connectedDirectory}
          </p>
        </div>
        <Button onClick={onComplete}>Open the editor</Button>
      </Panel>
    );
  const steps = updateAvailable ? UPDATE : setupCommandsFor(assignmentId);
  return (
    <>
      <Section
        title={updateAvailable ? "A new version is needed" : "In your terminal"}
        className="mt-0"
      >
        <Rows>
          {steps.map(({ command, label }, index) => (
            <Row
              key={command}
              lead={<RowMark>{index + 1}</RowMark>}
              title={label}
              facts={
                <code className="font-mono text-[0.84375rem]">{command}</code>
              }
            >
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Copy: ${label}`}
                className="text-muted-foreground"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(command)
                    .then(() => toast.copied())
                }
              >
                <Copy />
              </Button>
            </Row>
          ))}
        </Rows>
      </Section>
      <p role="status" className="text-muted-foreground mt-5">
        {server.errorMessage ??
          "This page goes on by itself as soon as the server runs."}
      </p>
      {!server.browserSupported && (
        <p className="text-muted-foreground mt-2">
          In this browser it may not connect. Chrome and Edge work.
        </p>
      )}
    </>
  );
}
