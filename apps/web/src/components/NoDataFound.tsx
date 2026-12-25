import type { ReactNode } from "react";

import { EmptyState } from "@tutly/ui/empty-state";
import type { IllustrationName } from "@tutly/ui/illustration";

interface NoDataFoundProps {
  message?: string;
  description?: string;
  className?: string;
  hideIllustration?: boolean;
  illustration?: IllustrationName;
  action?: ReactNode;
}

export default function NoDataFound({
  message = "Nothing here yet",
  description,
  className,
  hideIllustration = false,
  illustration = "papers",
  action,
}: NoDataFoundProps) {
  return (
    <EmptyState
      title={message}
      description={description}
      illustration={hideIllustration ? undefined : illustration}
      action={action}
      className={className}
    />
  );
}
