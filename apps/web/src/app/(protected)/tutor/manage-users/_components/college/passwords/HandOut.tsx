"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Download, Printer } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { toast } from "@tutly/ui/toast";

import { asText, savePasswords } from "./save";
import { Slips } from "./Slips";
import type { FirstPassword } from "./use-make-passwords";

const FIRST = 8;

/** Passwords are shown once, so they must leave this page in some way. */
export function HandOut({
  title,
  detail,
  people,
  onDone,
}: {
  title: string;
  detail: React.ReactNode;
  people: readonly FirstPassword[];
  onDone: () => void;
}) {
  const { user } = useAuthSession();
  const [all, setAll] = useState(false);
  /** Counts up, so that the same list can be printed again. */
  const [print, setPrint] = useState(0);
  const [isSafe, setSafe] = useState(people.length === 0);
  const [isSure, setSure] = useState(false);
  const question = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isSafe) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    // The menu and "back" lead away as well.
    const stay = (event: MouseEvent) => {
      const { target } = event;
      const link = target instanceof Element && target.closest("a[href]");
      // Saving a file clicks a link too.
      if (!link || link.hasAttribute("download")) return;
      event.preventDefault();
      event.stopPropagation();
      setSure(true);
      question.current?.scrollIntoView({ block: "center" });
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", stay, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", stay, true);
    };
  }, [isSafe]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText(people));
      setSafe(true);
      toast.copied("list");
    } catch (error) {
      toast.failed("copy the list", error);
    }
  };
  const save = async () => {
    try {
      await savePasswords(people);
      setSafe(true);
    } catch (error) {
      toast.failed("make the file", error);
    }
  };
  return (
    <div className="mx-auto max-w-[73.5rem] lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div className="min-w-0">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:text-[1.625rem]">
          {title}
        </h1>
        <div className="text-muted-foreground mt-1 text-[0.9375rem]">
          {detail}
        </div>
        {people.length > 0 && (
          <Section title="First passwords" className="mt-7">
            <p className="text-muted-foreground -mt-1 mb-1.5 text-[0.9375rem]">
              Each one works once, then the person chooses their own. You see
              them only now.
            </p>
            <Rows>
              {people
                .slice(0, all ? undefined : FIRST)
                .map(({ name, username, oneTimePassword }) => (
                  <li
                    key={username}
                    data-slot="row"
                    className="flex items-center gap-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-item truncate">{name}</p>
                      <p className="text-muted-foreground text-small truncate">
                        {username}
                      </p>
                    </div>
                    <code className="font-mono text-[0.9375rem] font-semibold whitespace-nowrap select-all">
                      {oneTimePassword}
                    </code>
                  </li>
                ))}
            </Rows>
            {!all && people.length > FIRST && (
              <Button
                variant="secondary"
                className="mt-3.5 w-full"
                onClick={() => setAll(true)}
              >
                Show all {people.length}
              </Button>
            )}
          </Section>
        )}
      </div>
      <aside className="max-lg:mt-8">
        {people.length > 0 && (
          <Panel title="Hand them out">
            <div className="mt-3 grid gap-2">
              <Button onClick={() => setPrint(print + 1)}>
                <Printer />
                Print slips
              </Button>
              <Button variant="secondary" onClick={() => void save()}>
                <Download />
                Excel
              </Button>
              <Button variant="secondary" onClick={() => void copy()}>
                <Copy />
                Copy
              </Button>
            </div>
            <p className="text-muted-foreground text-small mt-3 text-center text-balance">
              Lost one? You can always make a new one.
            </p>
          </Panel>
        )}
        <div ref={question} className="mt-4">
          {!isSafe && isSure ? (
            <div className="px-1">
              <p className="mb-2.5 text-[0.9375rem]">
                Nobody has printed, saved or copied them yet.
              </p>
              <div className="flex gap-2 *:flex-1">
                <Button onClick={() => setSure(false)}>Stay</Button>
                <Button variant="secondary" onClick={onDone}>
                  Leave
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => (isSafe ? onDone() : setSure(true))}
            >
              Done
            </Button>
          )}
        </div>
      </aside>
      {print > 0 && (
        <Slips
          key={print}
          people={people}
          college={user?.organization?.name ?? ""}
          onPrinted={() => setSafe(true)}
        />
      )}
    </div>
  );
}
