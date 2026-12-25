import { describe, expect, it } from "vitest";

import {
  openTiers,
  placesMovingUp,
  termStartOf,
  tierName,
} from "@tutly/utils/engagement";

import type { Group, Player } from "./league-groups";
import { addPlayers } from "./league-groups";

const player = (index: number, strength: Partial<Player> = {}): Player => ({
  userId: `u${index}`,
  tier: 1,
  recent: 0,
  // Any order that has nothing to do with the index.
  lot: String((index * 7919) % 10_007).padStart(5, "0"),
  ...strength,
});
const players = (
  count: number,
  strength?: (index: number) => Partial<Player>,
) =>
  Array.from({ length: count }, (_, index) => player(index, strength?.(index)));

const sizesOf = (groups: Group[]) => groups.map((one) => one.players.length);
const oneByOne = (joining: Player[]) =>
  joining.reduce<Group[]>((groups, one) => addPlayers(groups, [one]), []);

describe("groups of a league", () => {
  it("are one until it is full, then halves", () => {
    expect(sizesOf(addPlayers([], players(1)))).toEqual([1]);
    expect(sizesOf(addPlayers([], players(30)))).toEqual([30]);
    expect(sizesOf(addPlayers([], players(31)))).toEqual([16, 15]);
  });

  it.each([31, 64, 140, 557, 2900])(
    "are never small with %i players, however they arrive",
    (count) => {
      for (const groups of [
        oneByOne(players(count)),
        addPlayers([], players(count)),
        oneByOne(players(count, (index) => ({ recent: index }))),
      ]) {
        expect(sizesOf(groups).reduce((sum, one) => sum + one, 0)).toBe(count);
        expect(Math.min(...sizesOf(groups))).toBeGreaterThanOrEqual(15);
        expect(Math.max(...sizesOf(groups))).toBeLessThanOrEqual(30);
        const numbers = groups.map((group) => group.number);
        expect(new Set(numbers).size).toBe(numbers.length);
      }
    },
  );

  it("put similar students together, first by tier, then by points", () => {
    const mixed = players(120, (index) => ({
      tier: 1 + (index % 3),
      recent: (index * 37) % 101,
    }));
    const groups = oneByOne(mixed);
    const worth = ({ tier, recent }: Player) => tier * 1000 + recent;
    for (const [index, group] of groups.slice(1).entries()) {
      const strongestBelow = Math.max(...groups[index]!.players.map(worth));
      const weakest = Math.min(...group.players.map(worth));
      expect(weakest).toBeGreaterThanOrEqual(strongestBelow);
    }
  });

  it("leave most people where they were", () => {
    const before = addPlayers([], players(60));
    const after = addPlayers(before, [player(99)]);
    const numberOf = (groups: Group[], userId: string) =>
      groups.find((group) => group.players.some((p) => p.userId === userId))
        ?.number;
    const moved = players(60).filter(
      ({ userId }) => numberOf(before, userId) !== numberOf(after, userId),
    );
    expect(moved.length).toBeLessThanOrEqual(15);
  });
});

describe("tiers", () => {
  it("open with the size of the college", () => {
    expect([0, 89, 90, 179, 180].map(openTiers)).toEqual([3, 3, 4, 4, 5]);
    expect([1, 3, 5, 9].map(tierName)).toEqual([
      "Bronze",
      "Gold",
      "Diamond",
      "Diamond",
    ]);
  });

  it("let 40% move up from ten people, ten at most", () => {
    expect([0, 9, 10, 14, 24, 25, 30].map(placesMovingUp)).toEqual([
      0, 0, 4, 5, 9, 10, 10,
    ]);
  });

  it("start again with a new half-year", () => {
    const isSameTerm = (earlier: string, week: string) =>
      earlier >= termStartOf(week);
    expect(isSameTerm("2026-07-06", "2026-12-28")).toBe(true);
    expect(isSameTerm("2026-06-29", "2026-07-06")).toBe(false);
    expect(isSameTerm("2026-12-28", "2027-01-04")).toBe(false);
    expect(isSameTerm("2027-01-04", "2027-06-28")).toBe(true);
  });
});
