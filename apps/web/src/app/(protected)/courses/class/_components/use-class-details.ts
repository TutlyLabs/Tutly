import { useIsTouch } from "@/hooks/use-is-touch";
import { withoutDriveJumps } from "@/lib/chapters-on-touch";
import { api } from "@/trpc/react";

export function useClassDetails(classId: string) {
  const isTouch = useIsTouch();
  return api.classes.getClassDetails.useQuery(
    { id: classId },
    { select: isTouch ? withoutDriveJumps : undefined },
  );
}
