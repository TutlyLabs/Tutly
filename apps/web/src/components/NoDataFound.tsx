import { Inbox } from "lucide-react";

import { EmptyState } from "@tutly/ui/empty-state";

interface NoDataFoundProps {
  message?: string;
  description?: string;
  className?: string;
  hideIllustration?: boolean;
}

const NoDataFound = ({
  message = "No data found",
  description,
  className,
  hideIllustration = false,
}: NoDataFoundProps) => {
  return (
    <EmptyState
      icon={hideIllustration ? undefined : <Inbox />}
      title={message}
      description={description}
      className={className}
    />
  );
};

export default NoDataFound;
