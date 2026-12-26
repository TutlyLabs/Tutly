import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";

import type { Page } from "./types";
import { ContactButton } from "./ContactButton";
import { ResumeLink, resumeWaitsFor } from "./ResumeLink";
import { firstName } from "./types";

/** The last thing a visitor reads, when the person wants to hear from them. */
export function Ending({ page }: { page: Page }) {
  const { handle, name, openTo, takesMessages } = page;
  if (!handle || !takesMessages) return null;
  const person = firstName(name);
  return (
    <Panel className="mt-12 flex flex-wrap items-center gap-3.5 px-6 py-5 max-md:p-4.5">
      <PersonAvatar accountId={page.id ?? handle} src={page.image} size={56} />
      <p className="min-w-0 flex-1 leading-[1.4] max-md:basis-3/5">
        <b className="block text-[1.0625rem] font-semibold tracking-[-0.02em] text-balance">
          {openTo ?? `Write to ${person}`}
        </b>
        <span className="text-muted-foreground">
          {person} answers by email.
        </span>
      </p>
      <div className="flex gap-2 max-md:w-full max-md:*:flex-1">
        {!resumeWaitsFor(page) && <ResumeLink name={name} address={handle} />}
        <ContactButton person={person} address={handle} />
      </div>
    </Panel>
  );
}
