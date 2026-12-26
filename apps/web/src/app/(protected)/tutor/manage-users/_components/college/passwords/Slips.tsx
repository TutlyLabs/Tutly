"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { FirstPassword } from "./use-make-passwords";

/** Eight to a page, black on white, to cut apart. Only the printer sees them. */
export function Slips({
  people,
  college,
  onPrinted,
}: {
  people: readonly FirstPassword[];
  college: string;
  onPrinted: () => void;
}) {
  const done = useRef(onPrinted);
  useEffect(() => {
    const printed = () => done.current();
    window.addEventListener("afterprint", printed, { once: true });
    // The names need a moment to be laid out.
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", printed);
    };
  }, []);
  return createPortal(
    <ol data-print className="grid-cols-2 bg-white text-black">
      {people.map(({ name, username, oneTimePassword }) => (
        <li
          key={username}
          className="h-[64mm] break-inside-avoid overflow-hidden border border-dashed border-[#999] p-[7mm] text-[11pt] leading-[1.4]"
        >
          <p className="text-[9.5pt]">{college}</p>
          <p className="truncate text-[15pt] font-semibold">{name}</p>
          <dl className="mt-[2mm] grid grid-cols-[auto_1fr] gap-x-[4mm]">
            <dt>Open</dt>
            <dd className="font-semibold">{window.location.host}</dd>
            <dt>Roll number</dt>
            <dd className="font-semibold">{username}</dd>
          </dl>
          <p className="mt-[2.5mm] text-[9.5pt]">First password</p>
          <p className="font-mono text-[21pt] leading-tight font-bold whitespace-nowrap">
            {oneTimePassword}
          </p>
          <p className="text-[9.5pt]">
            Type it with the dash. Then you choose your own.
          </p>
        </li>
      ))}
    </ol>,
    document.body,
  );
}
