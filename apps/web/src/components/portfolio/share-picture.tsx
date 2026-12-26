import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

import { AWS_S3_URL } from "@/lib/constants";

import type { Outline } from "./outline";
import type { Page, Work } from "./types";
import { drawable } from "./drawable";
import { lineOf } from "./line";
import { outline } from "./outline";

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

/** Set by the renderer, or a picture of the text where it cannot do that. */
type Words = string | Outline | null;

const words = async (
  text: string | null | undefined,
  style: Parameters<typeof outline>[1],
): Promise<Words> => drawable(text) ?? (await outline(text, style));

const written = (text: Words, style: React.CSSProperties) =>
  typeof text === "string" ? (
    <div style={style}>{text}</div>
  ) : (
    text && (
      <div style={{ ...style, display: "flex" }}>
        <img src={text.src} width={text.width} height={text.height} alt="" />
      </div>
    )
  );

interface Listed {
  id: string;
  title: Words;
  sentence: Words;
  proof: string;
}

/** Only works with a title that our fonts can draw. */
async function listOf(works: Work[]): Promise<Listed[]> {
  const listed: Listed[] = [];
  const width = 470;
  for (const work of works) {
    if (listed.length === 3) break;
    const title = await words(work.title, {
      sizes: works.length === 1 ? [44, 36] : [32, 28],
      weight: 700,
      color: INK,
      width,
      lines: 2,
    });
    if (!title) continue;
    const sentence = await words(work.sentence, {
      sizes: [works.length === 1 ? 26 : 22],
      weight: 500,
      color: QUIET,
      width,
      lines: 3,
    });
    listed.push({ id: work.id, title, sentence, proof: proofWords(work) });
  }
  return listed;
}

/** Stands on the right when no work has a picture. */
function WorkList({ works }: { works: Listed[] }) {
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
          {written(work.title, {
            fontSize: isOne ? 46 : 34,
            fontWeight: 700,
            letterSpacing: isOne ? -1.8 : -1.2,
          })}
          {written(work.sentence, {
            marginTop: 4,
            fontSize: isOne ? 28 : 24,
            color: QUIET,
          })}
          {work.proof && (
            <div style={{ marginTop: 6, fontSize: 21, color: QUIET }}>
              {work.proof}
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
  /** What stands there when our fonts cannot draw the title. */
  title: { text: string; otherwise: string };
  line: string | null;
  foot?: string;
  photo: string | null;
  picture: string | null;
  works: Listed[];
}) {
  loaded ??= assets().catch((error: unknown) => {
    loaded = undefined;
    throw error;
  });
  const [medium, bold, crest] = await loaded;
  const isAlone = !picture && works.length === 0;
  const width = isAlone ? 1000 : 480;
  const [heading, below, last] = await Promise.all([
    words(title.text, {
      sizes: [58, 50, 42, 34],
      weight: 700,
      color: INK,
      width,
      lines: 3,
    }),
    words(line, { sizes: [26], weight: 500, color: QUIET, width, lines: 3 }),
    words(foot, { sizes: [24], weight: 700, color: INK, width, lines: 1 }),
  ]);
  const name = heading ?? title.otherwise;
  const length = typeof name === "string" ? name.length : 0;
  const size = length > 26 ? 44 : length > 16 ? 52 : 60;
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
          {written(name, {
            marginTop: 22,
            fontSize: size,
            fontWeight: 700,
            letterSpacing: -size / 22,
            lineHeight: 1.08,
          })}
          {written(below, {
            display: "block",
            marginTop: 12,
            fontSize: 26,
            lineHeight: 1.35,
            color: QUIET,
            lineClamp: 3,
          })}
          {written(last, { marginTop: 18, fontSize: 24, fontWeight: 700 })}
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
    title: { text: page.name, otherwise: "A profile on Tutly" },
    line: lineOf(page),
    photo,
    picture,
    works: picture ? [] : await listOf(page.work),
  });
}

export async function drawWork(page: Page, work: Work) {
  const [photo, picture] = await Promise.all([
    loadPicture(ownPhoto(page.image)),
    loadPicture(work.picture),
  ]);
  return draw({
    title: { text: work.title, otherwise: "A piece of work" },
    line: work.sentence,
    foot: `By ${page.name}`,
    photo,
    picture,
    works: [],
  });
}
