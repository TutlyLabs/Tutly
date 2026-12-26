import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

import { AWS_S3_URL } from "@/lib/constants";

import type { Page, Work } from "./types";
import { drawable } from "./drawable";
import { lineOf } from "./line";

export const SHARE_SIZE = { width: 1200, height: 630 };

const INK = "#17181c";
const QUIET = "#5b5f68";

const read = (file: string) =>
  readFile(path.join(process.cwd(), "public", file));

const assets = () =>
  Promise.all([
    read("fonts/onest-500.ttf"),
    read("fonts/onest-700.ttf"),
    read("figures/crest.png"),
  ]);
let loaded: ReturnType<typeof assets> | undefined;

const asData = (type: string, bytes: Buffer) =>
  `data:${type};base64,${bytes.toString("base64")}`;

const MAX_BYTES = 4 * 1024 * 1024;

/** `null` when it does not arrive in time or is nothing the renderer knows. */
async function loadPicture(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const answer = await fetch(url, { signal: AbortSignal.timeout(4_000) });
    if (!answer.ok) return null;
    const bytes = Buffer.from(await answer.arrayBuffer());
    if (bytes.length > MAX_BYTES) return null;
    if (bytes[0] === 0xff && bytes[1] === 0xd8)
      return asData("image/jpeg", bytes);
    return bytes.subarray(1, 4).toString() === "PNG"
      ? asData("image/png", bytes)
      : null;
  } catch {
    return null;
  }
}

/** People can set any address as their picture; only our storage is asked. */
const ownPhoto = (image: string | null) =>
  image?.startsWith(`${AWS_S3_URL}/`) ? image : null;

function proofWords({ reviewedAt, testsPassed }: Work) {
  if (reviewedAt && testsPassed)
    return "Reviewed by a mentor, all tests passed";
  if (reviewedAt) return "Reviewed by a mentor";
  return testsPassed ? "All tests passed" : "";
}

/** Only works with a title our font can draw. */
const drawableWorks = (works: Work[]) =>
  works.flatMap((work) => {
    const title = drawable(work.title);
    return title
      ? { ...work, title, sentence: drawable(work.sentence) ?? "" }
      : [];
  });

/** Stands on the right when no work has a picture. */
function WorkList({ works }: { works: Work[] }) {
  const isOne = works.length === 1;
  return (
    <div
      style={{
        position: "absolute",
        left: 640,
        top: 52,
        width: 620,
        height: 640,
        display: "flex",
        flexDirection: "column",
        justifyContent: isOne ? "center" : "flex-start",
        gap: 34,
        padding: isOne ? "0 104px 62px 48px" : "44px 100px 0 44px",
        borderRadius: 26,
        background: "#f4f4f2",
      }}
    >
      {works.map((work) => (
        <div key={work.id} style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: isOne ? 46 : 34,
              fontWeight: 700,
              letterSpacing: isOne ? -1.8 : -1.2,
            }}
          >
            {work.title}
          </div>
          {work.sentence && (
            <div
              style={{ marginTop: 4, fontSize: isOne ? 28 : 24, color: QUIET }}
            >
              {work.sentence}
            </div>
          )}
          {proofWords(work) && (
            <div style={{ marginTop: 6, fontSize: 21, color: QUIET }}>
              {proofWords(work)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

async function draw({
  title,
  line,
  foot,
  photo,
  picture,
  works,
}: {
  title: string;
  line: string | null;
  foot?: string;
  photo: string | null;
  picture: string | null;
  works: Work[];
}) {
  loaded ??= assets().catch((error: unknown) => {
    loaded = undefined;
    throw error;
  });
  const [medium, bold, crest] = await loaded;
  const isAlone = !picture && works.length === 0;
  const size = title.length > 26 ? 44 : title.length > 16 ? 52 : 60;
  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#ffffff",
          color: INK,
          fontFamily: "Onest",
          fontWeight: 500,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: isAlone ? 1080 : 540,
            padding: "52px 0 56px 60px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginBottom: "auto",
              fontSize: 27,
              fontWeight: 700,
              letterSpacing: -1.2,
            }}
          >
            <img
              src={asData("image/png", crest)}
              width={40}
              height={40}
              alt=""
            />
            Tutly
          </div>
          {photo && (
            <img
              src={photo}
              width={132}
              height={132}
              alt=""
              style={{ borderRadius: 66, objectFit: "cover" }}
            />
          )}
          <div
            style={{
              marginTop: 22,
              fontSize: size,
              fontWeight: 700,
              letterSpacing: -size / 22,
              lineHeight: 1.08,
            }}
          >
            {title}
          </div>
          {line && (
            <div
              style={{
                display: "block",
                marginTop: 12,
                fontSize: 26,
                lineHeight: 1.35,
                color: QUIET,
                lineClamp: 3,
              }}
            >
              {line}
            </div>
          )}
          {foot && (
            <div style={{ marginTop: 18, fontSize: 24, fontWeight: 700 }}>
              {foot}
            </div>
          )}
        </div>
        {picture ? (
          <div
            style={{
              position: "absolute",
              left: 640,
              top: 52,
              display: "flex",
              width: 1024,
              height: 640,
              overflow: "hidden",
              borderRadius: 26,
              border: "1px solid #e4e4e1",
            }}
          >
            <img
              src={picture}
              width={1024}
              height={640}
              alt=""
              style={{ objectFit: "cover", objectPosition: "top left" }}
            />
          </div>
        ) : (
          works.length > 0 && <WorkList works={works} />
        )}
      </div>
    ),
    {
      ...SHARE_SIZE,
      fonts: [
        { name: "Onest", data: medium, weight: 500 },
        { name: "Onest", data: bold, weight: 700 },
      ],
      // Kept by the visitor only: the page can be closed again at any time.
      headers: { "Cache-Control": "private, max-age=600" },
    },
  );
}

/** Who it is, and the first piece of work that has a picture. */
export async function drawProfile(page: Page) {
  const [photo, picture] = await Promise.all([
    loadPicture(ownPhoto(page.image)),
    loadPicture(page.work.find((work) => work.picture)?.picture ?? null),
  ]);
  return draw({
    title: drawable(page.name) ?? "A profile on Tutly",
    line: drawable(lineOf(page)),
    photo,
    picture,
    works: drawableWorks(page.work).slice(0, 3),
  });
}

export async function drawWork(page: Page, work: Work) {
  const name = drawable(page.name);
  const [photo, picture] = await Promise.all([
    loadPicture(ownPhoto(page.image)),
    loadPicture(work.picture),
  ]);
  return draw({
    title: drawable(work.title) ?? "A piece of work",
    line: drawable(work.sentence),
    foot: name ? `By ${name}` : undefined,
    photo,
    picture,
    works: [],
  });
}
