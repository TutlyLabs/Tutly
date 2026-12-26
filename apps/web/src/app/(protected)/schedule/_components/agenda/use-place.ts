"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import type { DayKey } from "@tutly/utils/engagement";
import { dayKeyOf, isDayKey } from "@tutly/utils/engagement";

import type { MonthKey } from "./items";
import { monthOf } from "./items";

interface Place {
  view: "agenda" | "month";
  month: MonthKey;
  /** One day alone, instead of what comes next. */
  day: DayKey | null;
}

/** Kept in the address, so that going back from a class leads here again. */
export function usePlace(): [Place, (next: Partial<Place>) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const today = dayKeyOf(new Date());

  const asked = params.get("day") ?? "";
  const day = isDayKey(asked) ? asked : null;
  const month = params.get("month") ?? "";
  const place: Place = {
    view: params.get("view") === "month" ? "month" : "agenda",
    month: isDayKey(`${month}-01`) ? month : monthOf(day ?? today),
    day,
  };
  const go = useCallback(
    (next: Partial<Place>) => {
      const query = new URLSearchParams(params);
      for (const [name, value] of Object.entries(next)) {
        if (value === null || value === "agenda") query.delete(name);
        else query.set(name, value);
      }
      const words = query.toString();
      router.replace(words ? `${pathname}?${words}` : pathname, {
        scroll: false,
      });
    },
    [params, pathname, router],
  );
  return [place, go];
}
