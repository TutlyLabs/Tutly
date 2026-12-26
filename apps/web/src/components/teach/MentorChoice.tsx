import { ChevronDown } from "lucide-react";

import { useRefresh } from "@/hooks/use-refresh";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

interface Named {
  username: string;
  name: string;
}

/** Not the name of anybody: usernames have no spaces. */
const NOBODY = "no mentor";

/** The mentor of one student in one course, and the choice of another one. */
export function MentorChoice({
  courseId,
  student,
  mentor,
  mentors,
  onAddMentor,
  className,
}: {
  courseId: string;
  student: Named;
  mentor: Named | null;
  /** All mentors of the course. */
  mentors: readonly { person: Named & { id: string } }[];
  /** Left out for somebody who may not add people to the course. */
  onAddMentor?: () => void;
  className?: string;
}) {
  const refresh = useRefresh();
  const give = api.staffCourses.giveMentors.useMutation({
    onSuccess: refresh,
    onError: (error) => toast.failed("change the mentor", error),
  });
  // The new name stands there at once, the page follows.
  const chosen = give.isPending
    ? give.variables.groups[0]?.mentorUsername
    : mentor?.username;
  const name =
    mentors.find(({ person }) => person.username === chosen)?.person.name ??
    (chosen ? mentor?.name : undefined);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="sm"
          disabled={give.isPending}
          aria-label={`Mentor of ${student.name}: ${name ?? "nobody"}`}
          className={cn(
            "relative max-w-full min-w-0 after:absolute after:-inset-1",
            !name && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">{name ?? "Choose"}</span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-[min(24rem,60dvh)] overflow-y-auto"
      >
        {mentors.length === 0 && (
          <DropdownMenuItem disabled={!onAddMentor} onSelect={onAddMentor}>
            {onAddMentor
              ? "Add a mentor to the course"
              : "The course has no mentor yet"}
          </DropdownMenuItem>
        )}
        <DropdownMenuRadioGroup
          value={chosen ?? NOBODY}
          onValueChange={(username) =>
            give.mutate({
              courseId,
              groups: [
                {
                  mentorUsername: username === NOBODY ? null : username,
                  usernames: [student.username],
                },
              ],
            })
          }
        >
          {mentors.map(({ person }) => (
            <DropdownMenuRadioItem key={person.id} value={person.username}>
              {person.name}
            </DropdownMenuRadioItem>
          ))}
          {chosen && (
            <DropdownMenuRadioItem value={NOBODY}>
              No mentor
            </DropdownMenuRadioItem>
          )}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
