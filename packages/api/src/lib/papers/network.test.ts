import { describe, expect, it } from "vitest";

import { isInNetworks } from "./network";

describe("isInNetworks", () => {
  it.each([
    ["10.4.7.1", ["10.4.0.0/16"], true],
    ["10.5.7.1", ["10.4.0.0/16"], false],
    ["10.5.7.1", ["10.4.0.0/16", "10.5.7.1"], true],
    ["2401:4900:1c::7", ["2401:4900::/32"], true],
    ["10.4.7.1", ["2401:4900::/32"], false],
    ["10.4.7.1", ["10.4.0.0/99", "nonsense"], false],
    ["nonsense", ["10.4.0.0/16"], false],
    [null, ["10.4.0.0/16"], false],
    [null, [], true],
  ])("%s in %s: %s", (address, networks, isInside) => {
    expect(isInNetworks(address, networks)).toBe(isInside);
  });
});
