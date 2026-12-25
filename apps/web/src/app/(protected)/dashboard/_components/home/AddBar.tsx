"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Upload } from "lucide-react";

import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";

interface Place {
  id: string;
  label: string;
}

export function AddBar({
  places,
  onNewWork,
}: {
  places: Place[];
  onNewWork: (courseId: string) => void;
}) {
  const router = useRouter();
  const [only] = places.length === 1 ? places : [];
  return (
    <nav
      aria-label="Add"
      className="flex gap-2 max-md:w-full max-md:*:flex-1 max-md:*:px-2"
    >
      <AddTo
        places={places}
        onPick={(id) => router.push(`/courses/detail?id=${id}&modal=newClass`)}
      >
        <Plus />
        Class
      </AddTo>
      <AddTo places={places} variant="secondary" onPick={onNewWork}>
        <Plus />
        Assignment
      </AddTo>
      <Button asChild size="sm" variant="secondary">
        <Link href={`/tutor/attendance${only ? `?courseId=${only.id}` : ""}`}>
          <Upload />
          Attendance
        </Link>
      </Button>
    </nav>
  );
}

/** With several courses on the page the button first asks for which one. */
function AddTo({
  places,
  onPick,
  variant,
  children,
}: {
  places: Place[];
  onPick: (courseId: string) => void;
  variant?: "secondary";
  children: React.ReactNode;
}) {
  const [first, second] = places;
  if (!first) return null;
  if (!second) {
    return (
      <Button size="sm" variant={variant} onClick={() => onPick(first.id)}>
        {children}
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant={variant}>
          {children}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-[min(26rem,70dvh)] max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto"
      >
        {places.map(({ id, label }) => (
          <DropdownMenuItem key={id} onSelect={() => onPick(id)}>
            <span className="truncate">{label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
