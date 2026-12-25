import Image from "next/image";

import { cn } from "@tutly/utils";

interface CertificateProps {
  id: string;
  studentName: string;
  rollNumber?: string;
  courseTitle?: string;
  organizationName?: string | null;
}

/** Colours are hex because the image export cannot read newer formats. */
export default function Certificate({
  id,
  studentName,
  rollNumber,
  courseTitle,
  organizationName,
}: CertificateProps) {
  return (
    <div
      id={id}
      className="relative h-[566px] w-[800px] text-center text-[#333333]"
    >
      <Image
        src="/gold_template.png"
        alt=""
        fill
        className="object-cover"
        priority
      />
      <div className="absolute inset-x-[90px] top-[196px] flex h-[232px] flex-col items-center justify-center gap-4">
        <p
          className={cn(
            "leading-tight font-bold text-[#000000] uppercase",
            studentName.length > 30 ? "text-2xl" : "text-3xl",
          )}
        >
          {studentName}
        </p>
        <p className="text-lg leading-normal font-medium">
          This certificate is awarded to{" "}
          <span className="font-bold">{studentName}</span>
          {rollNumber && (
            <>
              , bearing roll number{" "}
              <span className="font-bold">{rollNumber}</span>,
            </>
          )}{" "}
          for successfully completing the{" "}
          {courseTitle && <span className="font-bold">{courseTitle} </span>}
          Course. We recognize their dedication and hard work in acquiring the
          skills necessary for this course.
        </p>
      </div>
      <div className="absolute inset-x-[150px] top-[442px] flex flex-col items-center">
        <div className="mb-3 h-px w-40 bg-[#ffcc33]" />
        {organizationName && (
          <p className="text-base leading-snug font-bold text-[#2f276d]">
            {organizationName}
          </p>
        )}
        <p className="text-sm font-semibold text-[#555555]">
          Presented by <span className="text-[#2f276d]">Tutly</span>
        </p>
      </div>
    </div>
  );
}
