import { Plus } from "lucide-react";

import { PersonAvatar } from "@tutly/ui/person-avatar";

/** A panel in place of the ranking, while there is nothing to rank. */
export function LeagueState({
  tier,
  title,
  children,
  action,
}: {
  tier: string;
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel flex min-h-80 flex-col items-center justify-center px-6 py-10 text-center"
    >
      <img
        src={`/figures/league/${tier.toLowerCase()}.webp`}
        alt=""
        width={84}
        height={84}
      />
      <h2 className="text-title mt-4 text-balance">{title}</h2>
      <div className="text-muted-foreground mt-1.5 max-w-md text-pretty">
        {children}
      </div>
      {action && <div className="mt-5">{action}</div>}
    </section>
  );
}

/** Seats of a league that needs a few more students. */
export function Seats({ taken, needed }: { taken: number; needed: number }) {
  return (
    <span className="mt-5 flex justify-center gap-2.5" aria-hidden>
      {Array.from({ length: needed }, (_, index) =>
        index < taken ? (
          <PersonAvatar key={index} accountId={null} size={44} />
        ) : (
          <span
            key={index}
            className="inset-ring-track text-muted-foreground grid size-11 place-items-center rounded-full inset-ring-2"
          >
            <Plus className="size-4.5" />
          </span>
        ),
      )}
    </span>
  );
}
