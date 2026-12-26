import { cn } from "@tutly/utils";

/** Up to four numbers above a list. One that is zero is left out. */
/** "1 is writing", "32 are writing" */
export const count = (value: number, one: string, many: string) => ({
  value,
  words: value === 1 ? one : many,
});

export function Numbers({
  items,
}: {
  items: { value: number | string; words: string }[];
}) {
  const shown = items.filter(({ value }) => value !== 0);
  if (shown.length === 0) return null;
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel grid grid-cols-2 gap-y-4 px-5 py-4.5 md:grid-cols-4 md:px-6 md:py-5"
    >
      {shown.map(({ value, words }, index) => (
        <p
          key={words}
          className={cn(
            "text-muted-foreground text-[0.90625rem] leading-[1.4]",
            index > 0 && "md:border-track md:border-l md:pl-6",
            index % 2 === 1 &&
              "max-md:border-track max-md:border-l max-md:pl-5",
          )}
        >
          <b className="text-foreground block text-[1.625rem] leading-[1.25] font-[650] tracking-[-0.035em]">
            {typeof value === "number" ? value.toLocaleString("en-IN") : value}
          </b>
          {words}
        </p>
      ))}
    </section>
  );
}
