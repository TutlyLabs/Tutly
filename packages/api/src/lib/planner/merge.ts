/** When each field was last changed, in milliseconds of the server's clock. */
export type Stamps<F> = Partial<Record<keyof F & string, number>>;

export interface Merged<F> {
  fields: F;
  stamps: Stamps<F>;
}

export interface Change<F> {
  id: string;
  set: Partial<F>;
  /** By the clock of the device. */
  at: Record<string, number>;
}

export interface Clock {
  now: Date;
  /** Turns a time of the device into one of the server. */
  correct: (at?: Date | number) => Date;
}

/**
 * The clock of a device can be hours off. `sentAt` is its time now, so the
 * difference is known, and nothing can come from the future.
 */
export const clockOf = (sentAt: number, now: Date): Clock => ({
  now,
  correct: (at = sentAt) => {
    const time = Number(at) + now.getTime() - sentAt;
    return new Date(Math.max(0, Math.min(now.getTime(), time)));
  },
});

/**
 * Applies the fields that are newer than what is stored. The order of the calls
 * does not matter, and a change that arrives twice does nothing. Null when
 * nothing is new. `empty` names the fields.
 */
export function mergeChange<F extends object>(
  empty: F,
  stored: Merged<F> | null,
  { set, at }: Pick<Change<F>, "set" | "at">,
  clock: Clock,
  /** The device has corrected its times itself, and some lie ahead. */
  isExact = false,
): Merged<F> | null {
  const fields = { ...empty, ...stored?.fields };
  const stamps: Stamps<F> = { ...stored?.stamps };
  let isChanged = false;
  for (const name of Object.keys(empty) as (keyof F & string)[]) {
    let value: unknown = set[name];
    if (value === undefined) continue;
    if (value instanceof Date) {
      // Counted from the day the server heard of it, see `forgetDeleted`.
      if (name === "deletedAt") value = clock.now;
      else if (!isExact) value = clock.correct(value);
    }
    const stamp = clock.correct(at[name]).getTime();
    const known = stamps[name] ?? -1;
    const isNewer =
      stamp > known ||
      // The same moment on two devices: any rule, as long as it is one.
      (stamp === known && JSON.stringify(value) > JSON.stringify(fields[name]));
    if (!isNewer) continue;
    Object.assign(fields, { [name]: value });
    stamps[name] = stamp;
    isChanged = true;
  }
  return isChanged ? { fields, stamps } : null;
}
