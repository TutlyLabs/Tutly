import { InboxIcon } from "lucide-react";

import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { cn } from "@tutly/utils";

export function ChartCard({
  title,
  aside,
  className,
  contentClassName,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn("flex h-[300px] w-full flex-col", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 pb-2 sm:p-5 sm:pb-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {aside}
      </div>
      <div
        className={cn(
          "min-h-0 flex-1 p-4 pt-0 sm:p-5 sm:pt-0",
          contentClassName,
        )}
      >
        {children}
      </div>
    </Card>
  );
}

export function ChartEmpty({ message }: { message: string }) {
  return (
    <EmptyState
      icon={<InboxIcon />}
      title={message}
      className="h-full px-4 py-6"
    />
  );
}
