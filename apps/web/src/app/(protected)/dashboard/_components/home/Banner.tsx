import Link from "next/link";
import { Play } from "lucide-react";

import { CoursePhoto, useCoursePhoto } from "@/components/learn/CoursePhoto";
import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

export interface BannerProps {
  /** Names the subject: picks the logo and the photo. */
  course: string;
  photoIndex?: number;
  eyebrow?: React.ReactNode;
  title: string;
  lead?: string;
  teacher?: { id: string; name: string; image: string | null };
  when?: string;
  progress?: { done: number; total: number };
  action: { label: string; href: string; play?: boolean };
  next?: { title: string; detail?: string; href?: string };
}

export function Banner({
  course,
  photoIndex = 0,
  eyebrow,
  title,
  lead,
  teacher,
  when,
  progress,
  action,
  next,
}: BannerProps) {
  const { photo, onError } = useCoursePhoto(course, photoIndex);
  return (
    <section
      aria-label="Now"
      className="bg-stage text-on-stage rounded-panel relative isolate overflow-hidden md:h-95 dark:after:pointer-events-none dark:after:absolute dark:after:inset-0 dark:after:rounded-[inherit] dark:after:shadow-[inset_0_0_0_1px_#ffffff14]"
    >
      {!photo && (
        <span className="absolute inset-0 -z-10 bg-[radial-gradient(90%_140%_at_100%_0%,#2b3032,#10131400)]" />
      )}
      {photo && (
        <>
          <CoursePhoto
            photo={photo}
            onError={onError}
            priority
            sizes="(max-width: 767px) 100vw, 830px"
            className="h-50 w-full [mask-image:linear-gradient(#000_58%,#0000)] object-cover md:absolute md:top-0 md:right-0 md:-z-10 md:h-full md:w-[72%] md:[mask-image:linear-gradient(90deg,#0000_2%,#0003_14%,#000a_28%,#000_46%)]"
          />
          <span className="absolute inset-0 -z-10 hidden bg-[linear-gradient(90deg,var(--stage)_26%,#101314cc_38%,#10131400_54%)] md:block" />
        </>
      )}
      <div
        className={cn(
          "flex flex-col items-start px-4.5 pb-5.5 md:h-full md:w-[31.25rem] md:max-w-full md:py-8 md:pr-0 md:pl-9",
          photo ? "relative -mt-6 md:mt-0" : "pt-5.5",
        )}
      >
        <p className="flex max-w-full items-center gap-3 text-[0.9375rem] leading-[1.35] font-[550]">
          <SubjectLogo course={course} size={42} onPhoto />
          <span className="min-w-0">
            <span className="line-clamp-1">{course}</span>
            {eyebrow && (
              <span className="text-on-stage-muted text-small block font-normal">
                {eyebrow}
              </span>
            )}
          </span>
        </p>
        <h2
          className={cn(
            "line-clamp-3 max-w-[29.375rem] pb-[0.1em] font-[650] tracking-[-0.04em] text-balance",
            title.length > 44
              ? "mt-3.5 mb-1.75 text-[1.375rem] leading-[1.18] md:mt-4.5 md:mb-2 md:text-[1.6875rem]"
              : "mt-3.5 mb-1.75 text-[1.5625rem] leading-[1.12] md:mt-5.5 md:mb-2 md:text-[2.25rem]",
          )}
        >
          {title}
        </h2>
        {lead && (
          <p className="text-on-stage-muted max-w-95 text-base">{lead}</p>
        )}
        {teacher && (
          <p className="text-on-stage-muted flex max-w-full items-center gap-2.25 text-[0.90625rem]">
            <PersonAvatar
              accountId={teacher.id}
              src={teacher.image}
              size={26}
            />
            <Parts className="min-w-0">
              <b className="text-on-stage font-[550]">{teacher.name}</b>
              {when}
            </Parts>
          </p>
        )}
        {progress && progress.total > 0 && (
          <div className="text-on-stage-muted mt-4.5 w-62.5 max-w-full text-[0.84375rem]">
            <div className="mb-1.75 h-1.25 overflow-hidden rounded-full bg-white/17">
              <div
                className="h-full rounded-full bg-[#f7b23b]"
                style={{ width: `${(progress.done / progress.total) * 100}%` }}
              />
            </div>
            {progress.done} of {progress.total}{" "}
            {progress.total === 1 ? "assignment" : "assignments"} handed in
          </div>
        )}
        <div className="mt-4.5 flex w-full flex-col gap-3.5 md:mt-auto md:flex-row md:items-center md:gap-5">
          <Button
            asChild
            size="lg"
            variant="on-dark"
            className="focus-visible:!outline-white"
          >
            <Link href={action.href}>
              {action.play && <Play className="size-4.25 fill-current" />}
              {action.label}
            </Link>
          </Button>
          {next && (
            <p className="text-on-stage-muted text-small min-w-0 leading-[1.35]">
              {next.href ? (
                <Link
                  href={next.href}
                  className="text-on-stage line-clamp-1 font-[550] underline-offset-4 hover:underline"
                >
                  {next.title}
                </Link>
              ) : (
                next.title
              )}
              {next.detail}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
