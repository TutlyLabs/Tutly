import { cache } from "react";
import type { Metadata } from "next";

import { PublicFrame } from "@/components/portfolio/PublicFrame";
import { LinkIsOver } from "@/components/track/LinkIsOver";
import { classesWords } from "@/lib/own-course/words";
import { api } from "@/trpc/server";

import { SharedCourse } from "./SharedCourse";

interface Props {
  params: Promise<{ key: string }>;
}

/** Null when the link was ended or never existed. */
const getCourse = cache(async (key: string) =>
  api.ownCourses.shared({ key }).catch(() => null),
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  const course = await getCourse(key);
  // For those who have the link, not for search engines.
  const robots = { index: false, follow: false };
  if (!course) return { title: "Course · Tutly", robots };
  const { title, madeBy, classes } = course;
  const description = `${classesWords(classes.length)}${madeBy ? ` from ${madeBy}` : ""}. Watch it at your own pace.`;
  return {
    title: `${title} · Tutly`,
    description,
    robots,
    openGraph: {
      title,
      description,
      images: [{ url: "/logo-with-bg.png", width: 400, height: 400 }],
    },
    twitter: { card: "summary", title, description },
  };
}

export default async function SharedCoursePage({ params }: Props) {
  const { key } = await params;
  const course = await getCourse(key);
  return (
    <PublicFrame>
      {course ? <SharedCourse linkKey={key} course={course} /> : <LinkIsOver />}
    </PublicFrame>
  );
}
