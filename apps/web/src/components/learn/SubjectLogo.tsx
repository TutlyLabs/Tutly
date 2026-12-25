import { subjectOf } from "@/lib/subject";
import { cn } from "@tutly/utils";

/** The technology a course names, or an icon for its topic. */
export function SubjectLogo({
  course,
  size = 44,
  className,
}: {
  course: string;
  size?: number;
  className?: string;
}) {
  const { logo, icon: Icon } = subjectOf(course);
  const inner = Math.round(size * (size >= 40 ? 0.62 : 0.66));
  return (
    <span
      className={cn(
        "bg-logo-tile inline-grid shrink-0 place-items-center rounded-[27%] text-[#17181c]",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {logo ? (
        <img
          src={`/figures/logos/${logo}.svg`}
          alt=""
          width={inner}
          height={inner}
        />
      ) : (
        <Icon size={size * 0.5} aria-hidden />
      )}
    </span>
  );
}
