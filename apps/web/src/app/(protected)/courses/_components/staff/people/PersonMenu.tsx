import Link from "next/link";
import {
  ChartColumn,
  EllipsisVertical,
  MessageCircle,
  UserMinus,
  UsersRound,
} from "lucide-react";

import { useOpenChat } from "@/components/learn/MessageButton";
import { useRefresh } from "@/hooks/use-refresh";
import { firstName } from "@/lib/first-name";
import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { toast } from "@tutly/ui/toast";

interface Person {
  id: string;
  username: string;
  name: string;
}

/** What they would leave behind. */
export interface Leaving {
  person: Person;
  /** Of a mentor. */
  students: number;
  handedIn: number;
}

export function PersonMenu({
  person: { id, name },
  href,
  hrefLabel,
  onMove,
  onRemove,
}: {
  person: Person;
  href: string;
  hrefLabel: string;
  /** To another section, only for students. */
  onMove?: () => void;
  onRemove: () => void;
}) {
  const chat = useOpenChat();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`More about ${name}`}
        className="text-muted-foreground hover:bg-soft hover:text-foreground relative grid size-9 cursor-pointer place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-1"
      >
        <EllipsisVertical className="size-4.5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={href}>
            <ChartColumn />
            {hrefLabel}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => chat.mutate({ targetUserId: id })}>
          <MessageCircle />
          Message
        </DropdownMenuItem>
        {onMove && (
          <DropdownMenuItem onSelect={onMove}>
            <UsersRound />
            Change the section
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onRemove}>
          <UserMinus />
          Remove from the course
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RemoveDialog({
  courseId,
  leaving,
  onClose,
}: {
  courseId: string;
  /** Closed without one. */
  leaving: Leaving | undefined;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const remove = api.staffCourses.removePerson.useMutation({
    onSuccess: () => {
      toast.done(`${leaving?.person.name ?? "One person"} removed`);
      refresh();
      onClose();
    },
    onError: (error) => toast.failed("remove them", error),
  });
  return (
    <Dialog open={!!leaving} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {leaving && (
          <>
            <DialogHeader>
              <DialogTitle>Remove {leaving.person.name}?</DialogTitle>
              <DialogDescription>{whatHappens(leaving)}</DialogDescription>
            </DialogHeader>
            <div className="flex gap-2 max-sm:*:flex-1">
              {canGo(leaving) && (
                <Button
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate({
                      courseId,
                      username: leaving.person.username,
                    })
                  }
                >
                  Remove
                </Button>
              )}
              <Button data-first-focus variant="secondary" onClick={onClose}>
                {canGo(leaving) ? "Keep" : "Close"}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

const canGo = ({ students, handedIn }: Leaving) =>
  students === 0 && handedIn === 0;

function whatHappens({ person, students, handedIn }: Leaving) {
  const name = firstName(person.name);
  if (handedIn > 0) {
    return `${name} has handed in ${plural(handedIn, "assignment")} here. Without the course they would be lost, so ${name} stays.`;
  }
  if (students > 0) {
    return `${name} looks after ${plural(students, "student")}. Give them another mentor first.`;
  }
  return `${name} no longer sees this course and its chat. The account stays, and you can add ${name} again.`;
}
