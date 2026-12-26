import Link from "next/link";
import { Check, Search, X } from "lucide-react";

import type { RouterOutputs } from "@/trpc/react";
import { firstName } from "@/components/portfolio/types";
import { publicPath } from "@/lib/work-path";
import { Button } from "@tutly/ui/button";
import { Facts } from "@tutly/ui/panel";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import { CheckForm } from "./CheckForm";
import { onDay, Paper } from "./Paper";
import { TakeBack } from "./TakeBack";

type Answer = RouterOutputs["certificates"]["check"];

/** Real, no longer valid, or no such number. */
export function CheckView({
  answer,
  typed,
}: {
  answer: Answer;
  typed: string;
}) {
  if (answer.status === "UNKNOWN")
    return (
      <div className="mx-auto mt-8 max-w-115 md:mt-18">
        <RowMark className="mb-4 size-11">
          <Search />
        </RowMark>
        <h1 className="text-title">No certificate with this number</h1>
        <p className="text-muted-foreground mt-1.5 text-pretty">
          We looked for <b className="break-all">{typed}</b>. Please compare it
          with the paper: 8 and B are easy to mix up, for example.
        </p>
        <CheckForm className="mt-7" />
      </div>
    );

  const giver = answer.college ?? "Tutly";
  const takenBackAt = answer.takenBackAt;
  return (
    <>
      <style>{"@page { size: A4 landscape; margin: 0 }"}</style>
      <div className="grid items-center gap-6.5 md:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] md:gap-12">
        <div
          className={cn(
            "rounded-item overflow-hidden shadow-[0_0_0_1px_var(--line),0_12px_40px_#00000014] print:fixed print:inset-0 print:rounded-none print:shadow-none",
            takenBackAt && "opacity-45 grayscale",
          )}
        >
          <Paper paper={answer} logo={answer.collegeLogo} />
        </div>
        <div className="print:hidden">
          <span
            className={cn(
              "mb-4 grid size-12 place-items-center rounded-full",
              takenBackAt ? "bg-track" : "bg-success text-background",
            )}
          >
            {takenBackAt ? <X aria-hidden /> : <Check aria-hidden />}
          </span>
          <h1 className="text-title">
            {takenBackAt ? "No longer valid" : "This certificate is real"}
          </h1>
          <p className="text-muted-foreground mt-1.5 mb-4 text-pretty">
            {takenBackAt
              ? `${giver} took it back on ${onDay(takenBackAt)}.`
              : `${giver} gave it to ${answer.studentName.replace(/\.$/, "")}.`}
          </p>
          <div className="border-line border-t pt-2">
            <Facts
              items={[
                {
                  name: "Course",
                  value: (
                    <span className="block max-w-60 text-right text-pretty">
                      {answer.courseTitle}
                    </span>
                  ),
                },
                { name: "Finished", value: onDay(answer.finishedAt) },
                { name: "Number", value: answer.number },
              ]}
            />
          </div>
          <div className="mt-5 flex flex-wrap gap-2 max-md:*:flex-1">
            {answer.handle && !takenBackAt && (
              <Button asChild>
                <Link href={publicPath(answer.handle)}>
                  See {firstName(answer.studentName)}&apos;s work
                </Link>
              </Button>
            )}
            {answer.canTakeBack && (
              <TakeBack
                number={answer.number}
                isTakenBack={takenBackAt !== null}
              />
            )}
          </div>
        </div>
      </div>
      <CheckForm className="mt-11" />
    </>
  );
}
