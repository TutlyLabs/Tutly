import type * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rendered = vi.hoisted(() => ({
  effects: [] as { run: () => void | (() => void); deps?: unknown[] }[],
  sliders: [] as { max: number; onValueChange: (value: number[]) => void }[],
}));

// Tests run without a DOM, so effects are collected and started by hand.
vi.mock("react", async (original) => {
  const react = await original<typeof React>();
  return {
    ...react,
    useRef: (value: unknown) => ({ current: value ?? {} }),
    useEffect: (run: () => void, deps?: unknown[]) =>
      rendered.effects.push({ run, deps }),
  };
});
vi.mock("@tutly/ui/slider", () => ({
  Slider: (props: (typeof rendered.sliders)[number]) => {
    rendered.sliders.push(props);
    return null;
  },
}));
vi.mock("@tutly/ui/tooltip", () => {
  const Pass = ({ children }: { children: React.ReactNode }) => children;
  return {
    Tooltip: Pass,
    TooltipContent: Pass,
    TooltipProvider: Pass,
    TooltipTrigger: Pass,
  };
});
vi.mock("@tutly/ui/dropdown-menu", () => ({
  DropdownMenu: () => null,
  DropdownMenuContent: () => null,
  DropdownMenuItem: () => null,
  DropdownMenuTrigger: () => null,
}));

vi.mock("@/hooks/use-watch-progress", () => ({
  useWatchProgress: () => ({ update: vi.fn(), flush: vi.fn() }),
}));

import VideoPlayer from "./VideoPlayer";

const built = vi.fn();

beforeEach(() => {
  rendered.effects.length = 0;
  rendered.sliders.length = 0;
  built.mockClear();
  vi.stubGlobal("window", {
    YT: {
      Player: class {
        constructor(_: unknown, config: unknown) {
          built(config);
        }
      },
      PlayerState: { PLAYING: 1, BUFFERING: 3 },
    },
  });
  renderToStaticMarkup(<VideoPlayer videoId="abc" videoType="YOUTUBE" />);
});
afterEach(() => vi.unstubAllGlobals());

describe("the YouTube player", () => {
  it("is built again only for another video", () => {
    expect(rendered.effects[0]?.deps).toEqual(["abc", "YOUTUBE"]);
  });

  it("starts at the volume that was chosen last", () => {
    rendered.effects[0]?.run();
    expect(built).toHaveBeenCalledOnce();
    const { events } = built.mock.lastCall?.[0] as {
      events: { onReady: (event: object) => void };
    };

    rendered.sliders.find(({ max }) => max === 1)?.onValueChange([0.4]);
    const target = { getDuration: () => 60, setVolume: vi.fn() };
    events.onReady({ target });
    expect(target.setVolume).toHaveBeenCalledWith(40);
  });
});
