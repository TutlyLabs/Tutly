import { Ring } from "@/components/plan/Tick";
import type { Tracker } from "@/lib/planner/types";
import { cn } from "@tutly/utils";

type Kind = Tracker["kind"];

const Chapters = () => (
  <span className="flex flex-col gap-2">
    {[true, true, false].map((isOn, index) => (
      <span key={index} className="flex items-center gap-2.5">
        <Ring isOn={isOn} className="size-5" />
        <span className={cn(isOn && "text-muted-foreground")}>
          Chapter {index + 1}
        </span>
      </span>
    ))}
  </span>
);
const Count = () => (
  <span className="flex items-center gap-3.5">
    <Ring isOn={false} share={0.5} className="*:first:stroke-track size-13" />
    <span className="leading-tight">
      <b className="block text-base font-semibold">1 of 2</b>
      <span className="text-muted-foreground text-small">today</span>
    </span>
  </span>
);
const Days = () => (
  <span className="flex gap-1.25">
    {[1, 1, 0, 1, 1, 1, 0].map((isOn, index) => (
      <span
        key={index}
        className={cn(
          "size-6.5 rounded-[0.4375rem] max-md:size-4.5 max-md:rounded-[0.3125rem]",
          isOn ? "bg-foreground" : "bg-track",
        )}
      />
    ))}
  </span>
);

const KINDS: {
  kind: Kind;
  title: string;
  text: string;
  Picture: () => React.ReactNode;
}[] = [
  {
    kind: "LIST",
    title: "A list to finish",
    text: "Problems, chapters, lessons. Tick one after the other.",
    Picture: Chapters,
  },
  {
    kind: "AMOUNT",
    title: "So much a day",
    text: "Pages, minutes, problems. A little is a good start.",
    Picture: Count,
  },
  {
    kind: "DAILY",
    title: "Every day, yes or no",
    text: "A walk, a call, early to bed.",
    Picture: Days,
  },
];

/** The three kinds, each as it will look. */
export function KindCards({
  chosen,
  onChoose,
}: {
  chosen?: Kind;
  onChoose: (kind: Kind) => void;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-3 md:gap-4">
      {KINDS.map(({ kind, title, text, Picture }) => (
        <button
          key={kind}
          type="button"
          aria-pressed={chosen === undefined ? undefined : chosen === kind}
          onClick={() => onChoose(kind)}
          className={cn(
            "bg-panel rounded-panel flex cursor-pointer gap-4 p-5 text-left transition-shadow duration-150 max-md:items-center md:flex-col",
            chosen === kind
              ? "ring-foreground ring-2"
              : "hover:ring-line hover:ring-2",
          )}
        >
          <span
            aria-hidden
            className="flex shrink-0 items-center max-md:order-2 md:h-24"
          >
            <Picture />
          </span>
          <span className="min-w-0 flex-1">
            <b className="text-item block">{title}</b>
            <span className="text-muted-foreground text-small mt-1 block">
              {text}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
