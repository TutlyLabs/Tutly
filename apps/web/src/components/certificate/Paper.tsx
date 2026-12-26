import { encode } from "uqr";

import type { RouterOutputs } from "@/trpc/react";
import { counted } from "@/components/portfolio/types";
import { getPreviewUrl } from "@/lib/constants";
import { cn } from "@tutly/utils";

export type PaperData = RouterOutputs["certificates"]["issue"];

/** A4 across at 96 dots. Every size below follows the width of the paper. */
export const PAPER_WIDTH = 1123;
const HEIGHT = 794;
const at = (px: number) => `${((px / PAPER_WIDTH) * 100).toFixed(3)}cqw`;

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
export const onDay = (date: Date) => day.format(date);

/** What the course was made of, as far as there is something to say. */
export function courseWords({
  classes,
  assignments,
  allMarked,
}: Pick<PaperData, "classes" | "assignments" | "allMarked">) {
  const parts = [
    classes > 0 && counted(classes, "class", "classes"),
    counted(assignments, "assignment"),
  ].filter(Boolean);
  const each = !allMarked
    ? ""
    : assignments === 1
      ? ", marked"
      : ", each marked";
  return `${parts.join(" and ")}${each}.`;
}

/** Long names and titles get smaller, and then take a second line. */
const sizeFor = (text: string, sizes: [upTo: number, size: number][]) =>
  sizes.find(([upTo]) => text.length <= upTo)?.[1] ?? sizes.at(-1)![1];

const NAME: [number, number][] = [
  [20, 70],
  [30, 54],
  [44, 46],
  [60, 40],
];
const TITLE: [number, number][] = [
  [34, 38],
  [60, 30],
  [90, 26],
];

function QrCode({ text, size }: { text: string; size: number }) {
  const { data, size: cells } = encode(text, { ecc: "M", border: 0 });
  const path = data
    .flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cells} ${cells}" width="${cells * 16}" height="${cells * 16}" shape-rendering="crispEdges"><path fill="#17181c" d="${path}"/></svg>`;
  return (
    // A picture, because the PDF keeps the size of a picture right.
    <img
      src={`data:image/svg+xml,${encodeURIComponent(svg)}`}
      alt="QR code to check this certificate"
      style={{ width: at(size), height: at(size) }}
    />
  );
}

const small = { color: "#666a72", fontWeight: 400 };

/**
 * The certificate, the same on the screen and on paper. Colours are plain hex:
 * the download cannot read newer formats, and paper has no dark mode.
 */
export function Paper({
  paper,
  logo,
  className,
}: {
  paper: PaperData;
  /** Of the college. The crest only stands in when there is none. */
  logo?: string | null;
  className?: string;
}) {
  const base = getPreviewUrl();
  const facts = [
    { name: "Date", value: onDay(paper.finishedAt) },
    paper.signer
      ? { name: "Signed by", value: paper.signer }
      : paper.instructor && { name: "Instructor", value: paper.instructor },
    {
      name: `Check it at ${base.replace(/^https?:\/\//, "")}/certificate`,
      value: paper.number,
    },
  ].filter((fact) => typeof fact === "object" && fact !== null);

  return (
    <div className={cn("@container w-full", className)}>
      <div
        data-paper
        className="relative flex flex-col overflow-hidden"
        style={{
          aspectRatio: `${PAPER_WIDTH} / ${HEIGHT}`,
          padding: `${at(60)} ${at(68)} ${at(52)}`,
          background: "#ffffff",
          color: "#17181c",
          fontSize: at(20),
          lineHeight: 1.35,
        }}
      >
        <div className="flex items-center" style={{ gap: at(14) }}>
          <span
            className="grid shrink-0 place-items-center overflow-hidden"
            style={{
              width: at(54),
              height: at(54),
              borderRadius: at(15),
              border: "1px solid #e9e9e7",
            }}
          >
            <img
              src={logo || "/figures/crest.webp"}
              alt=""
              crossOrigin={logo ? "anonymous" : undefined}
              style={{ width: logo ? "100%" : "78%" }}
            />
          </span>
          <p style={{ fontSize: at(16), color: "#666a72" }}>
            <b
              className="block"
              style={{
                fontSize: at(20),
                fontWeight: 650,
                letterSpacing: "-0.02em",
                color: "#17181c",
              }}
            >
              {paper.college ?? "Tutly"}
            </b>
            {paper.college && "with Tutly"}
          </p>
        </div>

        <img
          src="/figures/certificate-medal.webp"
          alt=""
          className="absolute"
          style={{ right: at(40), top: at(150), width: at(330) }}
        />

        <div className="my-auto" style={{ maxWidth: at(690) }}>
          <p style={small}>This certifies that</p>
          <h2
            className="text-balance"
            style={{
              margin: `${at(4)} 0 ${at(20)}`,
              fontSize: at(sizeFor(paper.studentName, NAME)),
              fontWeight: 700,
              letterSpacing: "-0.05em",
              lineHeight: 1.08,
            }}
          >
            {paper.studentName}
          </h2>
          <p style={small}>finished the course</p>
          <h3
            className="text-balance"
            style={{
              marginTop: at(2),
              fontSize: at(sizeFor(paper.courseTitle, TITLE)),
              fontWeight: 650,
              letterSpacing: "-0.035em",
              lineHeight: 1.2,
            }}
          >
            {paper.courseTitle}
          </h3>
          <p style={{ ...small, marginTop: at(16), fontSize: at(18) }}>
            {courseWords(paper)}
          </p>
        </div>

        <div
          className="flex items-end"
          style={{
            gap: at(56),
            paddingTop: at(24),
            borderTop: "1px solid #e9e9e7",
          }}
        >
          {facts.map(({ name, value }) => (
            <p key={name} style={{ fontSize: at(18), fontWeight: 600 }}>
              <span className="block" style={{ ...small, fontSize: at(14) }}>
                {name}
              </span>
              {value}
            </p>
          ))}
          <span className="ml-auto">
            <QrCode text={`${base}/certificate/${paper.number}`} size={92} />
          </span>
        </div>
      </div>
    </div>
  );
}
