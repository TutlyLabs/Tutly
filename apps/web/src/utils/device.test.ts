import { describe, expect, it } from "vitest";

import { describeDevice } from "./device";

const WEBKIT = "AppleWebKit/537.36 (KHTML, like Gecko)";
const CHROME = `${WEBKIT} Chrome/143.0.0.0`;

describe("describeDevice", () => {
  it.each([
    [
      `Mozilla/5.0 (Linux; Android 14; K) ${CHROME} Mobile Safari/537.36`,
      "Android phone, Chrome",
      true,
    ],
    [
      `Mozilla/5.0 (Linux; Android 14; SM-X200) ${CHROME} Safari/537.36`,
      "Android tablet, Chrome",
      true,
    ],
    [
      `Mozilla/5.0 (Linux; Android 14; SM-A145F; wv) ${WEBKIT} Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36`,
      "Android phone, Tutly app",
      true,
    ],
    [
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36 Edg/143.0.0.0`,
      "Windows, Edge",
      false,
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
      "iPhone, Safari",
      true,
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0",
      "Mac, Firefox",
      false,
    ],
    ["", "Another device", false],
  ])("%s", (userAgent, name, isHandheld) => {
    expect(describeDevice(userAgent)).toEqual({ name, isHandheld });
  });
});
