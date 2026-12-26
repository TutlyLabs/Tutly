import "server-only";

import { createHash } from "node:crypto";
import type { Metadata } from "next";

import { getPreviewUrl } from "@/lib/constants";

import type { Page, Work } from "./types";
import { lineOf } from "./line";

/** Search engines stay out; links in chats still get a title and a picture. */
export const NOT_LISTED = { index: false, follow: false } as const;

/** Changes with what is on the picture, so that chats fetch a new one. */
function versionOf(page: Page, works: Work[]) {
  const content = [
    page.name,
    page.image,
    lineOf(page),
    ...works.flatMap(
      ({ title, sentence, picture, reviewedAt, testsPassed }) => [
        title,
        sentence,
        // The rest of the address changes every hour.
        picture && new URL(picture).pathname,
        Boolean(reviewedAt),
        testsPassed,
      ],
    ),
  ];
  return createHash("sha256")
    .update(JSON.stringify(content))
    .digest("hex")
    .slice(0, 12);
}

function meta(
  title: string,
  description: string,
  path: string,
  version: string,
  type: "profile" | "article",
): Metadata {
  const url = `${getPreviewUrl()}/u/${path}`;
  const images = [
    {
      url: `${url}/share.png?v=${version}`,
      width: 1200,
      height: 630,
      alt: title,
    },
  ];
  return {
    title: `${title} · Tutly`,
    description,
    robots: NOT_LISTED,
    openGraph: { title, description, url, siteName: "Tutly", type, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

const listed = (titles: string[]) => {
  const [first, second, ...rest] = titles;
  if (!second) return first;
  return rest.length > 0
    ? `${first}, ${second} and ${rest.length} more`
    : `${first} and ${second}`;
};

export function profileMeta(page: Page, address: string): Metadata {
  const line = lineOf(page);
  const works = listed(page.work.map(({ title }) => title));
  const description =
    [line && line.replace(/\.$/, ""), works && `Work: ${works}`, page.college]
      .filter(Boolean)
      .join(". ") || "On Tutly";
  return meta(
    page.name,
    description,
    address,
    versionOf(page, page.work.slice(0, 3)),
    "profile",
  );
}

export function workMeta(page: Page, work: Work, address: string): Metadata {
  return meta(
    `${work.title} by ${page.name}`,
    work.sentence || `A piece of work by ${page.name}`,
    `${address}/${work.id}`,
    versionOf(page, [work]),
    "article",
  );
}
