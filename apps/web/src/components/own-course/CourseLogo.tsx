import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { iconFor, trackerIcon } from "@/components/track/icons";
import { subjectOf } from "@/lib/subject";

/** The mark of a technology, or an icon: own courses are about anything. */
export function CourseLogo({ title, size }: { title: string; size: number }) {
  const icon = iconFor(title);
  if (subjectOf(title).logo || icon === "target")
    return <SubjectLogo course={title} size={size} />;
  return (
    <span
      className="bg-soft inline-grid shrink-0 place-items-center rounded-[27%] [&_svg]:size-1/2"
      style={{ width: size, height: size }}
    >
      {trackerIcon(icon)}
    </span>
  );
}
