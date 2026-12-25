import { LEAGUE } from "@tutly/utils/engagement";

/** Where a student stands: first the tier, then points of the last weeks. */
export interface Strength {
  tier: number;
  recent: number;
}

export interface Player extends Strength {
  userId: string;
  /** Decides between equals, differently every week. */
  lot: string;
}

export interface Group {
  number: number;
  players: Player[];
}

const compare = (a: Player, b: Player) =>
  a.tier - b.tier || a.recent - b.recent || (a.lot < b.lot ? -1 : 1);

/**
 * Adds newcomers to the group of their strength. A group that outgrows the limit
 * splits into a stronger and a weaker half, so there is one group until it is
 * full, and never a nearly empty one.
 */
export function addPlayers(
  groups: readonly Group[],
  newcomers: readonly Player[],
): Group[] {
  const result = groups
    .map((group) => ({ ...group, players: [...group.players].sort(compare) }))
    .sort((a, b) => compare(a.players[0]!, b.players[0]!));
  if (result.length === 0) result.push({ number: 1, players: [] });

  for (const player of newcomers) {
    const above = result.findIndex(
      ({ players: [weakest] }) => weakest && compare(weakest, player) > 0,
    );
    const index = Math.max(0, (above === -1 ? result.length : above) - 1);
    const { players } = result[index]!;
    players.push(player);
    players.sort(compare);
    if (players.length <= LEAGUE.groupMax) continue;
    const number = Math.max(...result.map((group) => group.number)) + 1;
    const stronger = players.splice(Math.ceil(players.length / 2));
    result.splice(index + 1, 0, { number, players: stronger });
  }
  return result;
}
