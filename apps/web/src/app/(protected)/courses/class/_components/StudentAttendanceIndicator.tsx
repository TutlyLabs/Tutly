"use client";

import { CheckCircle2, Clock, XCircle } from "lucide-react";
import Link from "next/link";
import { Badge } from "@tutly/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tutly/ui/tooltip";

interface StudentAttendanceIndicatorProps {
  courseId: string;
  attendance?: {
    username: string;
    attended: boolean;
    attendedDuration: number | null;
    user?: {
      name: string;
      image?: string | null;
      email?: string | null;
    };
  };
  attendanceUploaded: boolean;
}

function StatusChip({
  href,
  icon,
  label,
  tone,
  tooltip,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  tone: "success" | "danger" | "muted";
  tooltip?: string;
}) {
  const chip = (
    <Link
      href={href}
      target="_blank"
      className="inline-flex items-center"
      aria-label={label}
      title={label}
    >
      <Badge variant={tone} className="cursor-pointer">
        {icon}
        {/* Full label desktop, icon-only mobile */}
        <span className="hidden sm:inline">{label}</span>
      </Badge>
    </Link>
  );
  if (!tooltip) return chip;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{chip}</TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">{tooltip}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export default function StudentAttendanceIndicator({
  courseId,
  attendance,
  attendanceUploaded,
}: StudentAttendanceIndicatorProps) {
  const href = `/statistics/detail?id=${courseId}`;

  if (!attendanceUploaded) {
    return (
      <StatusChip
        href={href}
        tone="muted"
        icon={<Clock />}
        label="Attendance not marked"
      />
    );
  }

  if (attendance?.attended) {
    return (
      <StatusChip
        href={href}
        tone="success"
        icon={<CheckCircle2 />}
        label={
          attendance.attendedDuration
            ? `Present (${attendance.attendedDuration}m)`
            : "Present"
        }
      />
    );
  }

  // Absent (record exists but not attended, OR no record)
  const label = attendance?.attendedDuration
    ? `Absent (${attendance.attendedDuration}m)`
    : "Absent";
  return (
    <StatusChip
      href={href}
      tone="danger"
      icon={<XCircle />}
      label={label}
      tooltip={
        attendance?.attendedDuration
          ? "Below minimum attendance criteria set by instructor"
          : undefined
      }
    />
  );
}
