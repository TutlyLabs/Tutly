"use client";

import type { LucideIcon } from "lucide-react";
import { CloudRain, Fan, Moon, Trees, Volume1, Waves } from "lucide-react";

import { changeFocusSettings, useFocusSettings } from "@/lib/focus/settings";
import { previewSound } from "@/lib/focus/sound";
import type { SoundName } from "@/lib/focus/sounds";
import { cn } from "@tutly/utils";

const SOUNDS: { name: SoundName; label: string; icon: LucideIcon }[] = [
  { name: "rain", label: "Rain", icon: CloudRain },
  { name: "river", label: "River", icon: Waves },
  { name: "birds", label: "Birds", icon: Trees },
  { name: "fan", label: "Fan", icon: Fan },
  { name: "night", label: "Night", icon: Moon },
];

/** One at a time, off at first. A second press turns it off. */
export function Sounds({ isRunning }: { isRunning: boolean }) {
  const { sound, volume } = useFocusSettings();
  /** While nothing runs, one hears a few seconds of it. */
  const change = (next: SoundName | null, loudness = volume) => {
    changeFocusSettings({ sound: next, volume: loudness });
    if (!isRunning) previewSound(next, loudness);
  };
  return (
    <div className="mt-auto pt-6">
      <div className="mb-3 flex h-5 items-center justify-between">
        <h2 className="text-base font-semibold tracking-[-0.015em]">Sound</h2>
        {sound && (
          <label className="text-muted-foreground flex items-center gap-2">
            <Volume1 className="size-4.25" aria-hidden />
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(event) => change(sound, event.target.valueAsNumber)}
              className="accent-foreground h-1.25 w-18 cursor-pointer"
            />
          </label>
        )}
      </div>
      <div className="flex justify-between gap-1.5">
        {SOUNDS.map(({ name, label, icon: Icon }) => {
          const isOn = name === sound;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={isOn}
              onClick={() => change(isOn ? null : name)}
              className={cn(
                "grid h-14.5 max-w-15 flex-1 cursor-pointer place-content-center justify-items-center gap-1 rounded-[0.875rem] text-[0.78125rem] transition-colors duration-150",
                isOn
                  ? "bg-foreground text-background"
                  : "bg-track text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4.75" aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
