"use client";

import Link from "next/link";
import { Plus } from "lucide-react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";

import { newTestHref } from "../setup/links";

/** With several courses it asks for which one. */
export function NewTest({ isMain = false }: { isMain?: boolean }) {
  const { data } = api.staffCourses.list.useQuery();
  const courses = data?.filter(({ isOver }) => !isOver) ?? [];
  const [only] = courses;
  if (!only) return null;
  const look = isMain
    ? ({ variant: "default" } as const)
    : ({ variant: "secondary", className: "max-md:w-full" } as const);
  if (courses.length === 1)
    return (
      <Button asChild {...look}>
        <Link href={newTestHref(only.id)}>
          {!isMain && <Plus />}
          New test
        </Link>
      </Button>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button {...look}>
          {!isMain && <Plus />}
          New test
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-80">
        {courses.map(({ id, title }) => (
          <DropdownMenuItem key={id} asChild>
            <Link href={newTestHref(id)}>
              <span className="truncate">{title}</span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
