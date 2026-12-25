import Link from "next/link";
import { Play } from "lucide-react";

import { classHref, type Outline } from "@/components/learn/ClassRow";
import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function CourseHeader({ outline }: { outline: Outline }) {
  const { course, students, teacher, classes } = outline;
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-4 md:flex-nowrap">
      <SubjectLogo
        course={course.title}
        size={56}
        className="self-start max-md:!size-11 md:self-center"
      />
      <div className="min-w-0 flex-1">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
          {course.title}
        </h1>
        <Parts className="text-muted-foreground mt-0.75">
          {teacher.name}
          {classes.length > 0 && count(classes.length, "class", "classes")}
          {count(students, "student", "students")}
        </Parts>
      </div>
      <Button asChild className="max-md:h-11.5 max-md:w-full">
        <NextStep outline={outline} />
      </Button>
    </header>
  );
}

function NextStep({
  outline: { course, classes, chatId },
  ...props
}: { outline: Outline } & Omit<React.ComponentProps<typeof Link>, "href">) {
  const [latest] = classes;
  if (!latest) {
    return (
      <Link
        href={chatId ? `/community?g=${chatId}` : "/playgrounds"}
        {...props}
      >
        {chatId ? "Open the course chat" : "Open a playground"}
      </Link>
    );
  }
  const verb = latest.hasVideo ? "Watch" : "Open";
  return (
    <Link href={classHref(course.id, latest.id)} {...props}>
      {latest.hasVideo && !latest.live && <Play className="fill-current" />}
      {latest.live
        ? "Join class"
        : latest.number
          ? `${verb} class ${latest.number}`
          : `${verb} the newest class`}
    </Link>
  );
}
