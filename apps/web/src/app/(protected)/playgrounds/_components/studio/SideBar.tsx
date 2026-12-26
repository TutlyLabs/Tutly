"use client";

import { ClipboardList, Files, Search } from "lucide-react";

import { cn } from "@tutly/utils";

import { useIDE } from "../ide/ideStore";

const EXERCISE = { id: "assignment", name: "Exercise", icon: ClipboardList };
const OTHERS = [
  { id: "files", name: "Files", icon: Files },
  { id: "search", name: "Search", icon: Search },
];

/** What stands beside the code. The open one closes when it is chosen again. */
export function SideBar({
  hasAssignment,
  restrictFiles,
}: {
  hasAssignment: boolean;
  /** Only the files that are open belong to the student. */
  restrictFiles: boolean;
}) {
  const { state, setSidebarActive } = useIDE();
  const items = [
    ...(hasAssignment ? [EXERCISE] : []),
    ...(restrictFiles ? [] : OTHERS),
  ];
  if (items.length === 0) return null;
  return (
    <nav
      aria-label="Beside the code"
      className="bg-panel border-line flex w-18 shrink-0 flex-col gap-1 border-r p-1.5"
    >
      {items.map(({ id, name, icon: Icon }) => {
        const isOpen = state.sidebar.visible && state.sidebar.active === id;
        return (
          <button
            key={id}
            type="button"
            aria-expanded={isOpen}
            onClick={() => setSidebarActive(id as typeof state.sidebar.active)}
            className={cn(
              "rounded-item text-micro flex cursor-pointer flex-col items-center gap-1 py-2 font-medium transition-colors duration-150",
              isOpen
                ? "bg-track text-foreground"
                : "text-muted-foreground hover:bg-soft hover:text-foreground",
            )}
          >
            <Icon aria-hidden className="size-4.5" />
            {name}
          </button>
        );
      })}
    </nav>
  );
}
