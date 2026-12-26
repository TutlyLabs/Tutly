"use client";

import { useCourseMark } from "@/components/learn/course-marks";
import { subjectOf } from "@/lib/subject";
import { cn } from "@tutly/utils";

/** The technology a course names, or an icon for its topic. */
export function SubjectLogo({
  course,
  image,
  size = 44,
  className,
}: {
  course: string;
  /**
   * One of our own marks, other pictures are not shown. `null`: the title
   * decides. Left out: what staff chose for the course with this title.
   */
  image?: string | null;
  size?: number;
  className?: string;
}) {
  const chosen = useCourseMark(course);
  const { logo, icon: Icon } = subjectOf(
    course,
    image === undefined ? chosen : image,
  );
  const inner = size >= 40 ? 0.62 : 0.66;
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
          width={Math.round(size * inner)}
          height={Math.round(size * inner)}
          className="aspect-square h-auto"
          style={{ width: `${inner * 100}%` }}
        />
      ) : (
        <Icon size={size * 0.5} aria-hidden />
      )}
    </span>
  );
}
