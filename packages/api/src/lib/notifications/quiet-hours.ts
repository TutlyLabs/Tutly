const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;

/** Opens the morning gradually, so not everyone taps in the same second. */
const SPREAD_MS = 15 * MINUTE_MS;

export interface QuietHours {
  /** Minutes after local midnight. */
  start: number;
  end: number;
  timezone: string;
}

const DEFAULT: QuietHours = {
  start: 22 * 60,
  end: 8 * 60,
  timezone: "Asia/Kolkata",
};

/** Reads `PUSH_QUIET_HOURS`, for example `22:00-08:00`, and `PUSH_TIMEZONE`. */
export function getQuietHours(env = process.env): QuietHours {
  const timezone = env.PUSH_TIMEZONE ?? DEFAULT.timezone;
  const match = /^(\d\d?):(\d\d)-(\d\d?):(\d\d)$/.exec(
    env.PUSH_QUIET_HOURS ?? "",
  );
  if (!match) return { ...DEFAULT, timezone };
  const [startHour, startMinute, endHour, endMinute] = match
    .slice(1)
    .map(Number) as [number, number, number, number];
  return {
    start: startHour * 60 + startMinute,
    end: endHour * 60 + endMinute,
    timezone,
  };
}

function localMinute(at: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const read = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  return read("hour") * 60 + read("minute");
}

/** `now` during the day; a moment shortly after the quiet hours otherwise. */
export function nextPushTime(
  now: Date,
  quiet: QuietHours = getQuietHours(),
  random: () => number = Math.random,
): Date {
  const minute = localMinute(now, quiet.timezone);
  const isQuiet =
    quiet.start <= quiet.end
      ? minute >= quiet.start && minute < quiet.end
      : minute >= quiet.start || minute < quiet.end;
  if (!isQuiet) return now;

  const wait = (quiet.end - minute + DAY_MINUTES) % DAY_MINUTES;
  const startOfMinute = Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS;
  return new Date(
    startOfMinute + wait * MINUTE_MS + Math.floor(random() * SPREAD_MS),
  );
}
