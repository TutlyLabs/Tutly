"use client";

import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { plural } from "@/lib/plural";

import { HandOut } from "./HandOut";
import type { useMakePasswords } from "./use-make-passwords";

/** How far it is while passwords are made, then the list to hand out. */
export function PasswordsOnTheWay({
  making: { made, left, skipped, isWorking, error, goOn },
  title,
  detail,
  onDone,
}: {
  making: ReturnType<typeof useMakePasswords>;
  title: string;
  detail?: React.ReactNode;
  onDone: () => void;
}) {
  const total = made.length + skipped + left.length;
  if (isWorking || error)
    return (
      <Panel
        title={isWorking ? "Making first passwords" : "It stopped on the way"}
        className="mx-auto mt-6 max-w-md"
      >
        <Progress
          value={made.length + skipped}
          max={total}
          label="First passwords"
        />
        <p className="text-muted-foreground mt-2.5 text-[0.90625rem]">
          {made.length + skipped} of {total}.{" "}
          {isWorking
            ? "Please keep this page open."
            : "Nothing is lost, go on when you are connected again."}
        </p>
        {!isWorking && (
          <Button className="mt-3.5 w-full" onClick={() => void goOn()}>
            Go on
          </Button>
        )}
      </Panel>
    );
  return (
    <HandOut
      title={title}
      detail={
        <>
          {detail}
          {skipped > 0 && (
            <p>
              {plural(skipped, "person", "people")} chose an own password in the
              meantime.
            </p>
          )}
        </>
      }
      people={made}
      onDone={onDone}
    />
  );
}
