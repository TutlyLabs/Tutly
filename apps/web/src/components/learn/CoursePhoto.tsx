"use client";

import { useState } from "react";

import { photoFor, type Photo } from "@/lib/photos";
import { subjectOf } from "@/lib/subject";

/** A photo of the subject, or null when there is none or it did not load. */
export function useCoursePhoto(course: string, index: number) {
  const [failed, setFailed] = useState(false);
  return {
    photo: failed ? null : photoFor(subjectOf(course).topic, index),
    onError: () => setFailed(true),
  };
}

export function CoursePhoto({
  photo,
  sizes,
  priority,
  onError,
  className,
}: {
  photo: Photo;
  sizes: string;
  priority?: boolean;
  onError: () => void;
  className?: string;
}) {
  return (
    <picture>
      <source type="image/avif" srcSet={photo.avif} sizes={sizes} />
      <source type="image/webp" srcSet={photo.webp} sizes={sizes} />
      <img
        src={photo.fallback}
        alt=""
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        onError={onError}
        className={className}
        style={{ objectPosition: photo.focus }}
      />
    </picture>
  );
}
