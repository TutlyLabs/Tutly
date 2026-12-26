import { useState } from "react";
import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";

import { ChoiceRow } from "@/components/teach/ChoiceRow";
import { SearchBox } from "@/components/teach/SearchBox";
import { useRefresh } from "@/hooks/use-refresh";
import { plural } from "@/lib/plural";
import type { RouterInputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";

import {
  addListHref,
  addOneHref,
} from "../../../../tutor/manage-users/_components/college/hrefs";
import type { CoursePage } from "../StaffCourse";

export type NewRole = RouterInputs["staffCourses"]["outsiders"]["role"];

const NAMES = { STUDENT: "student", MENTOR: "mentor" };

/** People who have an account already. New accounts come from a sheet. */
export function AddPeople({
  course,
  role,
  onClose,
}: {
  course: CoursePage;
  /** Closed without one. */
  role: NewRole | undefined;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!role} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-lg">
        {role && <Choose course={course} role={role} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Choose({
  course: { id: courseId, isOpen },
  role,
  onClose,
}: {
  course: CoursePage;
  role: NewRole;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const { data, isError, refetch } = api.staffCourses.outsiders.useQuery(
    { courseId, role, search },
    { placeholderData: keepPreviousData },
  );
  const add = api.staffCourses.addPeople.useMutation({
    onSuccess: ({ added }) => {
      toast.done(`${plural(added, NAMES[role])} added`);
      refresh();
      onClose();
    },
    onError: (error) => toast.failed(`add the ${NAMES[role]}s`, error),
  });
  const isNobody = data?.total === 0 && search === "";
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {role === "MENTOR" ? "Add mentors" : "Add students"}
        </DialogTitle>
        <DialogDescription>
          {isNobody
            ? `Every ${NAMES[role]} of your college is in this course.`
            : `From your college. They see the course ${isOpen ? "at once" : "when you open it"}.`}
        </DialogDescription>
      </DialogHeader>
      {!isNobody && (
        <>
          <SearchBox
            label="Name or roll number"
            value={text}
            onChange={setText}
          />
          <div className="-mx-2 max-h-[min(24rem,45dvh)] overflow-y-auto px-2">
            {!data ? (
              isError ? (
                <LoadError onRetry={() => void refetch()} />
              ) : (
                <Skeleton className="h-48 rounded-2xl" />
              )
            ) : data.items.length === 0 ? (
              <p className="text-muted-foreground py-6">
                Nobody is called “{search}”.
              </p>
            ) : (
              <Rows>
                {data.items.map(({ id, username, name, image }) => (
                  <ChoiceRow
                    key={id}
                    title={name}
                    detail={username}
                    lead={<PersonAvatar accountId={id} src={image} size={40} />}
                    checked={chosen.includes(username)}
                    onChange={(on) =>
                      setChosen(
                        on
                          ? [...chosen, username]
                          : chosen.filter((other) => other !== username),
                      )
                    }
                  />
                ))}
              </Rows>
            )}
            {data && data.total > data.items.length && (
              <p className="text-muted-foreground text-small py-3">
                And {data.total - data.items.length} more. Search for a name or
                a roll number.
              </p>
            )}
          </div>
        </>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {!isNobody && (
          <Button
            className="max-sm:w-full"
            disabled={chosen.length === 0 || add.isPending}
            onClick={() => add.mutate({ courseId, usernames: [...chosen] })}
          >
            {chosen.length > 0
              ? `Add ${plural(chosen.length, NAMES[role])}`
              : "Add"}
          </Button>
        )}
        <Button asChild variant="secondary" className="max-sm:w-full">
          <Link
            href={
              role === "MENTOR" ? addOneHref(courseId) : addListHref(courseId)
            }
          >
            {role === "MENTOR" ? "Somebody new" : "Paste a list"}
          </Link>
        </Button>
      </div>
    </>
  );
}
