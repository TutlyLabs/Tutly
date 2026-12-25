import { PersonAvatar } from "@tutly/ui/person-avatar";

/** Words from a person. Always says who wrote it and about what. */
export function Quote({
  by,
  children,
  source,
}: {
  by: { id: string; image: string | null };
  children: string;
  source: React.ReactNode;
}) {
  return (
    <figure
      data-slot="panel"
      className="bg-panel rounded-box flex gap-4 p-4 md:px-5.5 md:py-5"
    >
      <PersonAvatar accountId={by.id} src={by.image} size={44} />
      <div className="min-w-0">
        <blockquote className="line-clamp-6 text-base leading-normal font-medium tracking-[-0.01em] whitespace-pre-line">
          “{children}”
        </blockquote>
        <figcaption className="text-muted-foreground text-small mt-1.5">
          {source}
        </figcaption>
      </div>
    </figure>
  );
}
