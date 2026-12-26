"use client";

import { CodeXml } from "lucide-react";
import { FaGithub } from "react-icons/fa6";
import {
  SiCodechef,
  SiCodeforces,
  SiHackerrank,
  SiLeetcode,
} from "react-icons/si";

import { api } from "@/trpc/react";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import type { Page } from "./types";
import { Tile } from "./marks";
import { githubLink, textOf, webLink } from "./types";

const SITES: Record<
  string,
  {
    name: string;
    icon: React.ComponentType<{ size?: number }>;
    page: (handle: string) => string;
  }
> = {
  leetcode: {
    name: "LeetCode",
    icon: SiLeetcode,
    page: (handle) => `https://leetcode.com/u/${handle}`,
  },
  codechef: {
    name: "CodeChef",
    icon: SiCodechef,
    page: (handle) => `https://www.codechef.com/users/${handle}`,
  },
  codeforces: {
    name: "Codeforces",
    icon: SiCodeforces,
    page: (handle) => `https://codeforces.com/profile/${handle}`,
  },
  hackerrank: {
    name: "HackerRank",
    icon: SiHackerrank,
    page: (handle) => `https://www.hackerrank.com/profile/${handle}`,
  },
  interviewbit: {
    name: "InterviewBit",
    icon: CodeXml,
    page: (handle) => `https://www.interviewbit.com/profile/${handle}`,
  },
};

/** The numbers come later than the page: the sites are slow to answer. */
export function CodingProfiles({
  address,
  profile,
  action,
}: {
  action?: React.ReactNode;
  address: string;
  profile: Pick<NonNullable<Page["profile"]>, "professionalProfiles"> | null;
}) {
  const handles = (profile?.professionalProfiles ?? {}) as object;
  const sites = Object.keys(SITES).filter((site) => textOf(handles, site));
  const github = textOf(handles, "github");
  const { data } = api.portfolio.coding.useQuery(
    { address },
    { enabled: sites.length > 0, staleTime: Infinity, retry: false },
  );
  // On its own it already stands at the top of the page.
  if (sites.length === 0) return null;

  const factOf = (site: string) => {
    const score = data?.find(({ platform }) => platform === site);
    if (score?.solved) return `${score.solved.toLocaleString("en-IN")} solved`;
    if (score?.rating) return `Rating ${score.rating.toLocaleString("en-IN")}`;
    return nameOn(textOf(handles, site));
  };
  return (
    <Section title="Coding profiles" aside={action}>
      <Rows>
        {sites.map((site) => {
          const { name, icon, page: pageOf } = SITES[site]!;
          const handle = textOf(handles, site);
          return (
            <SiteRow
              key={site}
              icon={icon}
              name={name}
              fact={factOf(site)}
              href={
                handle.includes("/")
                  ? webLink(handle)
                  : pageOf(encodeURIComponent(handle))
              }
            />
          );
        })}
        {github && (
          <SiteRow
            icon={FaGithub}
            name="GitHub"
            fact={nameOn(github)}
            href={githubLink(github)}
          />
        )}
      </Rows>
    </Section>
  );
}

/** The last part of a typed address, which is the name on that site. */
const nameOn = (typed: string) =>
  typed.replace(/\/+$/, "").split("/").pop()?.replace(/^@/, "") ?? typed;

function SiteRow({
  icon,
  name,
  fact,
  href,
}: {
  icon: React.ComponentType<{ size?: number }>;
  name: string;
  fact: string;
  href: string | null;
}) {
  return (
    <Row
      lead={<Tile icon={icon} />}
      title={
        href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="underline-offset-4 hover:underline"
          >
            {name}
          </a>
        ) : (
          name
        )
      }
      facts={fact}
    />
  );
}
