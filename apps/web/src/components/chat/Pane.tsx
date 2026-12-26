import { ChevronLeft, Search, X } from "lucide-react";

import { cn } from "@tutly/utils";

/** The grey pane beside the chats. On a phone it covers the screen. */
export const paneClass = (isPhone: boolean) =>
  cn(
    "bg-panel relative flex min-h-0 min-w-0 flex-col overflow-hidden",
    isPhone ? "fixed inset-0 z-50" : "rounded-panel",
  );

export const PANE_BUTTON =
  "hover:bg-track grid size-9.5 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150";

export function PaneHeader({
  isPhone,
  onBack,
  face,
  title,
  sub,
  children,
}: {
  isPhone: boolean;
  onBack: () => void;
  face: React.ReactNode;
  title: React.ReactNode;
  sub: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <header className="border-line max-md:bg-background flex items-center gap-3 border-b py-3 pr-2.5 pl-1.5 max-md:pt-[max(0.75rem,env(safe-area-inset-top))] md:py-3.5 md:pl-4.5">
      {isPhone && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to the chats"
          className="-mr-2 grid size-10 shrink-0 cursor-pointer place-items-center"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </button>
      )}
      {face}
      <div className="min-w-0 flex-1 leading-[1.3]">
        <h1 className="truncate text-[1.03125rem] font-semibold tracking-[-0.015em]">
          {title}
        </h1>
        <p className="text-muted-foreground min-h-[1.3em] truncate text-[0.84375rem]">
          {sub}
        </p>
      </div>
      {children}
    </header>
  );
}

export function PaneSearch({
  label,
  value,
  onChange,
  onClose,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <label className="border-line flex items-center gap-3 border-b px-4.5 py-2">
      <Search
        className="text-muted-foreground size-4.25 shrink-0"
        aria-hidden
      />
      <input
        autoFocus
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        placeholder={label}
        aria-label={label}
        className="placeholder:text-muted-foreground h-9 min-w-0 flex-1 bg-transparent outline-none! [&::-webkit-search-cancel-button]:hidden"
      />
      <button
        type="button"
        onClick={onClose}
        aria-label="Close the search"
        className="text-muted-foreground hover:text-foreground grid size-9 cursor-pointer place-items-center rounded-full"
      >
        <X className="size-4.5" aria-hidden />
      </button>
    </label>
  );
}
