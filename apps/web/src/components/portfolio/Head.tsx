import { CircleCheck, Globe } from "lucide-react";
import {
  FaFacebookF,
  FaGithub,
  FaLinkedinIn,
  FaQuora,
  FaXTwitter,
} from "react-icons/fa6";

import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

import type { Page } from "./types";
import { ContactButton } from "./ContactButton";
import { lineOf } from "./line";
import { ResumeLink, resumeWaitsFor } from "./ResumeLink";
import { ShareButton } from "./ShareButton";
import { firstName, githubLink, textOf, webLink } from "./types";

const SOCIAL = [
  { key: "linkedin", name: "LinkedIn", icon: FaLinkedinIn },
  { key: "twitter", name: "X", icon: FaXTwitter },
  { key: "facebook", name: "Facebook", icon: FaFacebookF },
  { key: "quora", name: "Quora", icon: FaQuora },
  { key: "website", name: "Website", icon: Globe },
];

function linksOf({ profile, name }: Page) {
  const github = githubLink(textOf(profile?.professionalProfiles, "github"));
  const social = SOCIAL.flatMap(({ key, name: site, icon }) => {
    const href = webLink(textOf(profile?.socialLinks, key));
    return href ? { href, label: `${firstName(name)} on ${site}`, icon } : [];
  });
  return github
    ? [
        { href: github, label: `${firstName(name)} on GitHub`, icon: FaGithub },
        ...social,
      ]
    : social;
}

export function Head({
  page,
  actions,
}: {
  page: Page;
  actions?: React.ReactNode;
}) {
  const line = lineOf(page);
  const links = linksOf(page);
  // Without a link of their own, others only see the page inside the college.
  const address = page.handle ?? page.username;
  const study = [
    textOf(page.profile?.academicDetails, "branch"),
    textOf(page.profile?.academicDetails, "academicYear"),
  ]
    .filter(Boolean)
    .join(", ");
  const college =
    page.college ?? textOf(page.profile?.academicDetails, "college");
  return (
    <header className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-start gap-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center md:gap-6">
      <PersonAvatar
        accountId={page.id ?? page.handle}
        src={page.image}
        size={112}
        className={cn("!size-19", page.image ? "md:!size-28" : "md:!size-22")}
      />
      <div className="min-w-0 max-md:self-center">
        <h1 className="text-[1.4375rem] leading-[1.2] font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
          {page.name}
        </h1>
        {line && (
          <p className="mt-0.75 text-[0.96875rem] leading-[1.4] text-pretty md:text-[1.0625rem]">
            {line}
          </p>
        )}
        <Parts className="text-muted-foreground max-md:text-small mt-1">
          {study || null}
          {college !== "" && (
            <>
              {college}
              {page.college && (
                <CircleCheck
                  className="ml-1.25 inline size-3.75 align-[-2px]"
                  aria-label="Checked by Tutly"
                />
              )}
            </>
          )}
          {page.place}
        </Parts>
        {(page.openTo ?? links.length > 0) && (
          <div className="mt-2.75 flex flex-wrap items-center gap-2.5">
            {page.openTo && (
              <span className="bg-soft text-small inline-flex min-h-8.5 items-center rounded-full px-3.25 py-1 font-[550]">
                {page.openTo}
              </span>
            )}
            <span className="flex gap-1.5">
              {links.map(({ href, label, icon: Icon }) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  aria-label={label}
                  className="bg-soft hover:bg-track grid size-8.5 place-items-center rounded-full transition-colors duration-150 max-md:size-10"
                >
                  <Icon className="size-4.25" aria-hidden />
                </a>
              ))}
            </span>
          </div>
        )}
      </div>
      <nav
        aria-label="This page"
        className="flex gap-2 max-md:col-span-full max-md:*:flex-1"
      >
        {actions ??
          (address && (
            <>
              <ShareButton name={page.name} address={address} />
              {!resumeWaitsFor(page) && (
                <ResumeLink name={page.name} address={address} />
              )}
              {page.takesMessages && (
                <ContactButton
                  person={firstName(page.name)}
                  address={address}
                  variant="secondary"
                />
              )}
            </>
          ))}
      </nav>
    </header>
  );
}
