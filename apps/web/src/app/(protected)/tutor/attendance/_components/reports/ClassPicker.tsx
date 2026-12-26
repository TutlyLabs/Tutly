"use client";

import { useState } from "react";

import { dayName } from "@/lib/when";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@tutly/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { RowMark } from "@tutly/ui/row";
import { classTitle } from "@tutly/utils/titles";

import type { StaffClass, StaffCourse } from "./types";

export function ClassPicker({
  classes,
  courses,
  onPick,
  children,
}: {
  classes: readonly StaffClass[];
  courses: readonly StaffCourse[];
  onPick: (classId: string) => void;
  /** The button that opens it. */
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const courseTitle = (id: string) =>
    courses.find((course) => course.id === id)?.title ?? "";
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-88 max-w-[calc(100vw-2rem)] p-0"
      >
        <Command>
          <CommandInput placeholder="Class, course or date" />
          <CommandList>
            <CommandEmpty>No class fits.</CommandEmpty>
            {isOpen &&
              classes.map((item) => (
                <CommandItem
                  key={item.id}
                  value={`${classTitle(item.title)} ${dayName(item.heldAt)} ${courseTitle(item.courseId)} ${item.id}`}
                  onSelect={() => {
                    onPick(item.id);
                    setIsOpen(false);
                  }}
                >
                  <RowMark className="size-8 text-[0.8125rem]">
                    {item.number}
                  </RowMark>
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate font-medium">
                      {classTitle(item.title)}
                    </span>
                    <span className="text-muted-foreground block truncate text-[0.8125rem]">
                      {dayName(item.heldAt)}, {courseTitle(item.courseId)}
                    </span>
                  </span>
                </CommandItem>
              ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
