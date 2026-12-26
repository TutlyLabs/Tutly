import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { jsPDF } from "jspdf";
import { encode } from "uqr";

import { getPreviewUrl } from "@/lib/constants";

import type { Page, Work } from "./types";
import { drawable } from "./drawable";
import { lineOf } from "./line";
import { githubLink, inMonth, period, rowsOf, textOf, webLink } from "./types";

/** Points on A4. Text stays text, so that a reader for resumes finds it. */
const PAGE = { width: 595.28, height: 841.89 };
const LEFT = 45;
const RIGHT = PAGE.width - LEFT;
const COLUMN = LEFT + 91.5;
const FOOT = PAGE.height - 96;

const INK = "#17181c";
const QUIET = "#4b4f57";
const LINE = "#d9d9d6";

let fonts: Promise<[string, string]> | undefined;
const loadFonts = () =>
  (fonts ??= Promise.all(
    (["500", "700"] as const).map(async (weight) =>
      (
        await readFile(
          path.join(process.cwd(), "public", "fonts", `onest-${weight}.ttf`),
        )
      ).toString("base64"),
    ),
  ).then(
    (loaded) => loaded as [string, string],
    (error: unknown) => {
      fonts = undefined;
      throw error;
    },
  ));

interface Entry {
  title: string;
  side?: string;
  text?: string;
  url?: string | null;
}

const proofOf = ({ reviewedAt, testsPassed }: Work) =>
  reviewedAt
    ? testsPassed
      ? "Reviewed by a mentor, all tests passed."
      : "Reviewed by a mentor."
    : testsPassed
      ? "All tests passed."
      : "";

const ended = (sentence: string) =>
  sentence && !/[.!?…]$/.test(sentence) ? `${sentence}.` : sentence;

const withoutProtocol = (url: string) =>
  url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function contentOf(page: Page, pageUrl: string | null) {
  const { profile } = page;
  const work: Entry[] = page.work.slice(0, 4).map((each) => ({
    title: each.title,
    side: each.skills.slice(0, 4).join(", "),
    text: [ended(each.sentence), proofOf(each)].filter(Boolean).join(" "),
    url: pageUrl && `${pageUrl}/${each.id}`,
  }));
  const experience: Entry[] = rowsOf(profile?.experiences)
    .slice(0, 4)
    .map((job) => ({
      title: [textOf(job, "role"), textOf(job, "company")]
        .filter(Boolean)
        .join(", "),
      side: period(textOf(job, "startDate"), textOf(job, "endDate")),
      text: textOf(job, "description"),
    }));
  const college = page.college ?? textOf(profile?.academicDetails, "college");
  const education: Entry[] = college
    ? [
        {
          title: college,
          side: textOf(profile?.academicDetails, "academicYear"),
          text: textOf(profile?.academicDetails, "branch"),
        },
      ]
    : [];
  const skills = [
    ...new Set([
      ...(page.proof?.skills ?? []).map(({ name }) => name),
      ...(profile?.skills ?? []).map((skill) => skill.trim()),
    ]),
  ].filter(Boolean);
  const certificates: Entry[] = page.certificates
    .slice(0, 5)
    .map(({ number, courseTitle, finishedAt }) => ({
      title: courseTitle,
      side: `${inMonth(finishedAt)}, ${number}`,
      url: `${getPreviewUrl()}/certificate/${number}`,
    }));
  const contact = [
    page.place && { text: page.place, url: null },
    pageUrl && { text: withoutProtocol(pageUrl), url: pageUrl },
    ...[
      githubLink(textOf(profile?.professionalProfiles, "github")),
      webLink(textOf(profile?.socialLinks, "linkedin")),
      webLink(textOf(profile?.socialLinks, "website")),
    ].map((url) => url && { text: withoutProtocol(url), url }),
  ].filter((each) => typeof each === "object" && each !== null);
  return { work, experience, education, skills, certificates, contact };
}

function drawCode(
  pdf: jsPDF,
  url: string,
  left: number,
  top: number,
  width: number,
) {
  const { data, size } = encode(url, { ecc: "M", border: 0 });
  const cell = width / size;
  pdf.setFillColor(INK);
  data.forEach((row, line) => {
    for (let from = 0; from < size; from++) {
      if (!row[from]) continue;
      let to = from;
      while (row[to + 1]) to++;
      // A little more than a cell, or thin white lines show between them.
      const across = (to - from + 1) * cell + 0.05;
      const y = top + line * cell;
      pdf.rect(left + from * cell, y, across, cell + 0.05, "F");
      from = to;
    }
  });
}

/** One page, made from what the reader of the profile may see. */
export async function drawResume(page: Page): Promise<ArrayBuffer> {
  const [medium, bold] = await loadFonts();
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  pdf.addFileToVFS("onest-500.ttf", medium);
  pdf.addFont("onest-500.ttf", "Onest", "normal");
  pdf.addFileToVFS("onest-700.ttf", bold);
  pdf.addFont("onest-700.ttf", "Onest", "bold");
  const name = drawable(page.name) ?? page.name;
  pdf.setProperties({ title: `${name}, resume`, author: name });

  // A link nobody can open does not belong on a resume.
  const pageUrl =
    page.isOpen && page.handle ? `${getPreviewUrl()}/u/${page.handle}` : null;
  const content = contentOf(page, pageUrl);

  const style = (size: number, color: string, weight: "normal" | "bold") => {
    pdf.setFont("Onest", weight);
    pdf.setFontSize(size);
    pdf.setTextColor(color);
  };
  const lines = (text: string, width: number): string[] =>
    pdf.splitTextToSize(text, width) as string[];

  // ---------- who
  let y = 62;
  style(8.6, INK, "normal");
  const contact = content.contact.flatMap(({ text, url }) => {
    let shown = drawable(text);
    if (!shown) return [];
    if (pdf.getTextWidth(shown) > 210) {
      while (pdf.getTextWidth(`${shown}…`) > 210) shown = shown.slice(0, -1);
      shown += "…";
    }
    return { shown, url };
  });
  const widest = Math.max(
    0,
    ...contact.map(({ shown }) => pdf.getTextWidth(shown)),
  );
  contact.forEach(({ shown, url }, index) => {
    const at = 54 + index * 14;
    pdf.text(shown, RIGHT, at, { align: "right" });
    if (url) {
      const width = pdf.getTextWidth(shown);
      pdf.link(RIGHT - width, at - 9, width, 12, { url });
    }
  });
  const forName = RIGHT - LEFT - widest - 24;
  let size = 23;
  style(size, INK, "bold");
  while (size > 12 && lines(name, forName).length > 2)
    style(--size, INK, "bold");
  for (const part of lines(name, forName)) {
    pdf.text(part, LEFT, y);
    y += size + 1;
  }
  const line = drawable(lineOf(page));
  if (line) {
    style(10.6, INK, "normal");
    for (const part of lines(line, forName).slice(0, 3)) {
      pdf.text(part, LEFT, y);
      y += 14.5;
    }
  }
  y = Math.max(y, 54 + contact.length * 14) + 4;
  pdf.setDrawColor(INK);
  pdf.setLineWidth(0.75);
  pdf.line(LEFT, y, RIGHT, y);
  y += 28;

  // ---------- the parts
  const heading = (title: string) => {
    style(10, INK, "bold");
    pdf.text(title, LEFT, y);
  };
  const part = (title: string, entries: Entry[], end = FOOT) => {
    let isFirst = true;
    for (const entry of entries) {
      const entryTitle = drawable(entry.title);
      if (!entryTitle) continue;
      const side = drawable(entry.side) ?? "";
      style(9.6, QUIET, "normal");
      const sideWidth = side ? pdf.getTextWidth(side) + 14 : 0;
      // Each text is measured in the size it is drawn in.
      style(9.9, QUIET, "normal");
      const text = lines(drawable(entry.text) ?? "", RIGHT - COLUMN).filter(
        Boolean,
      );
      style(10.8, INK, "bold");
      const titles = lines(entryTitle, RIGHT - COLUMN - sideWidth);
      const height = titles.length * 14 + text.length * 13.6;
      // One page: what does not fit any more is on the profile.
      if (y + height > end) break;
      if (isFirst) {
        heading(title);
        isFirst = false;
      }
      style(9.6, QUIET, "normal");
      if (side) pdf.text(side, RIGHT, y, { align: "right" });
      style(10.8, INK, "bold");
      pdf.text(titles, COLUMN, y, { lineHeightFactor: 1.3 });
      if (entry.url)
        pdf.link(COLUMN, y - 10, pdf.getTextWidth(titles[0]!), 13, {
          url: entry.url,
        });
      y += titles.length * 14 + 1.6;
      style(9.9, QUIET, "normal");
      for (const row of text) {
        pdf.text(row, COLUMN, y);
        y += 13.6;
      }
      y += 11;
    }
    if (!isFirst) y += 9;
  };
  const skills = drawable(content.skills.slice(0, 16).join(", "));
  style(10, INK, "normal");
  const rows = skills ? lines(skills, RIGHT - COLUMN) : [];
  // The short parts keep their place when there is a lot of work.
  const kept =
    content.education.length * 62 +
    (rows.length > 0 ? rows.length * 14 + 20 : 0) +
    Math.min(content.certificates.length, 2) * 28;
  part("Work", content.work, FOOT - kept);
  part("Experience", content.experience, FOOT - kept);
  part("Education", content.education);
  if (rows.length > 0) {
    if (y + rows.length * 14 < FOOT) {
      heading("Skills");
      style(10, INK, "normal");
      for (const row of rows) {
        pdf.text(row, COLUMN, y);
        y += 14;
      }
      y += 20;
    }
  }
  part("Certificates", content.certificates);

  // ---------- the way to the page
  const hasCertificates = content.certificates.length > 0;
  if (pageUrl || hasCertificates) {
    const top = PAGE.height - 84;
    pdf.setDrawColor(LINE);
    pdf.line(LEFT, top - 10, RIGHT, top - 10);
    let at = top + (pageUrl && !hasCertificates ? 28 : 21);
    const beside = pageUrl ? LEFT + 63 : LEFT;
    if (pageUrl) {
      drawCode(pdf, pageUrl, LEFT, top, 49);
      const words = "See the work with your camera, or at ";
      const address = withoutProtocol(pageUrl);
      style(9.6, QUIET, "normal");
      pdf.text(words, beside, at);
      const from = beside + pdf.getTextWidth(words);
      style(9.6, INK, "bold");
      pdf.text(address, from, at);
      pdf.link(from, at - 9, pdf.getTextWidth(address), 12, { url: pageUrl });
      at += 14;
    }
    if (hasCertificates) {
      style(9.6, QUIET, "normal");
      pdf.text(
        `${content.certificates.length > 1 ? "Each certificate" : "The certificate"} can be checked${content.certificates.length > 1 ? ", the first one" : ""} at ${withoutProtocol(content.certificates[0]!.url ?? "")}.`,
        beside,
        at,
      );
    }
  }
  return pdf.output("arraybuffer");
}
