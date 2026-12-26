"use client";

import { useState } from "react";
import { Ellipsis } from "lucide-react";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { useFeatures } from "@/lib/use-feature";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { toast } from "@tutly/ui/toast";
import { addDays, weekKeyOf } from "@tutly/utils/engagement";

import { CourseSwitches } from "./CourseSwitches";
import { CourseMarks, NoCourse, useCourse } from "./MarksRanking";
import { RankTable } from "./RankTable";
import { TakePoints } from "./TakePoints";
import { pointsText } from "./words";

type BoardRow = RouterOutputs["league"]["courseTop"][number];
type Unusual = RouterOutputs["league"]["audit"][number];

/** Points where they are switched on, and always the marks. */
export function StaffLeague({
  user,
}: {
  user: { username: string; role: string };
}) {
  const { isPending, has, hasIn } = useFeatures();
  const filters = api.leaderboard.getFilters.useQuery();
  const { course, picker } = useCourse(filters.data);
  if (filters.isError)
    return <LoadError onRetry={() => void filters.refetch()} />;
  if (isPending || !filters.data)
    return <Skeleton className="rounded-panel h-80 max-w-[52rem]" />;
  if (!course) return <NoCourse />;
  const { id: courseId } = course;
  const isMentor = user.role === "MENTOR";
  const marks = (
    <CourseMarks
      // Another course has other mentors and begins on its first page.
      key={courseId}
      courseId={courseId}
      mentors={filters.data.mentors}
      username={user.username}
      isMentor={isMentor}
    />
  );
  return (
    <div className="max-w-[52rem]">
      <PhoneTitle>
        {has("engagement.league") ? "League" : "Leaderboard"}
      </PhoneTitle>
      {picker}
      {hasIn(courseId, "engagement.points") ? (
        <Tabs defaultValue="points">
          <TabsList className="mb-5">
            <TabsTrigger value="points">Points</TabsTrigger>
            <TabsTrigger value="marks">Marks</TabsTrigger>
          </TabsList>
          <TabsContent value="points">
            <Points courseId={courseId} isMentor={isMentor} />
          </TabsContent>
          <TabsContent value="marks">{marks}</TabsContent>
        </Tabs>
      ) : (
        marks
      )}
      {!isMentor && <CourseSwitches courseId={courseId} />}
    </div>
  );
}

function Points({
  courseId,
  isMentor,
}: {
  courseId: string;
  isMentor: boolean;
}) {
  const { hasIn } = useFeatures();
  const isOn = hasIn(courseId, "engagement.league");
  return (
    <>
      {!isOn ? (
        <EmptyState thing="hourglass" title="The League is off in this course">
          Students earn points for their level, and nobody is compared.
        </EmptyState>
      ) : isMentor ? (
        <OwnGroup courseId={courseId} />
      ) : (
        <WholeCourse courseId={courseId} />
      )}
      {!isMentor && isOn && <WorthALook courseId={courseId} />}
    </>
  );
}

const NobodyYet = () => (
  <EmptyState thing="hourglass" title="Nobody has points yet">
    Students show here with their first hand-in, notes or practice.
  </EmptyState>
);

/** A mentor sees everyone, also those who have not started this week. */
function OwnGroup({ courseId }: { courseId: string }) {
  const { data, isError, refetch } = api.league.mentorGroup.useQuery({
    courseId,
  });
  if (isError) return <LoadError onRetry={() => void refetch()} />;
  if (data === undefined) return <Skeleton className="rounded-panel h-80" />;
  if (data === null) {
    return (
      <EmptyState thing="speech" title="No students yet">
        Your group shows here once students are assigned to you.
      </EmptyState>
    );
  }
  return (
    <>
      <p className="text-muted-foreground mb-2">
        This week, {data.average} points per student. Last week {data.lastWeek}.
      </p>
      <Board rows={data.rows} courseId={courseId} />
    </>
  );
}

function WholeCourse({ courseId }: { courseId: string }) {
  const { data, isError, refetch } = api.league.courseTop.useQuery({
    courseId,
  });
  if (isError) return <LoadError onRetry={() => void refetch()} />;
  if (!data) return <Skeleton className="rounded-panel h-80" />;
  if (data.length === 0) return <NobodyYet />;
  return (
    <>
      <p className="text-muted-foreground mb-2">
        The first ten, with all points since the course began.
      </p>
      <Board rows={data} courseId={courseId} canChange />
    </>
  );
}

function Board({
  rows,
  courseId,
  canChange = false,
}: {
  rows: BoardRow[];
  courseId: string;
  canChange?: boolean;
}) {
  const [chosen, setChosen] = useState<BoardRow["student"]>(null);
  const utils = api.useUtils();
  const { mutate } = api.engagement.removeNickname.useMutation({
    onSuccess: ({ isRemoved }) => {
      if (isRemoved) toast.done("Nickname removed. The student was told.");
      else toast.check("The student has already changed it.");
      void utils.league.invalidate();
    },
  });
  if (rows.length === 0) return <NobodyYet />;
  return (
    <>
      <RankTable
        people={rows}
        detail={(row) => {
          const isNickname = row.student?.name !== row.name;
          const open = row.classOpenPoints
            ? `${pointsText(row.classOpenPoints)} from open classes`
            : null;
          const text = [isNickname && row.student?.name, open]
            .filter(Boolean)
            .join(", ");
          return (
            text && (
              <p className="text-muted-foreground text-small text-pretty">
                {text}
              </p>
            )
          );
        }}
        action={
          canChange
            ? ({ name, student }) =>
                student && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`More about ${student.name}`}
                      >
                        <Ellipsis />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {student.name !== name && (
                        <DropdownMenuItem
                          onSelect={() =>
                            mutate({
                              courseId,
                              username: student.username,
                              nickname: name,
                            })
                          }
                        >
                          Remove nickname
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={() => setChosen(student)}>
                        Take points away…
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
            : undefined
        }
      />
      {chosen && (
        <TakePoints
          courseId={courseId}
          student={chosen}
          onClose={() => setChosen(null)}
        />
      )}
    </>
  );
}

const REASONS: Record<Unusual["reasons"][number], string> = {
  SUDDEN_JUMP: "Far more than in the weeks before",
  MOSTLY_CLASS_OPEN: "Mostly from open classes",
};

/** Weeks that stand out. Nothing happens by itself. */
function WorthALook({ courseId }: { courseId: string }) {
  const thisWeek = weekKeyOf(new Date());
  const current = api.league.audit.useQuery({ courseId, weekKey: thisWeek });
  const last = api.league.audit.useQuery({
    courseId,
    weekKey: addDays(thisWeek, -7),
  });
  const found = [
    ...(current.data ?? []).map((one) => ({ ...one, when: "This week" })),
    ...(last.data ?? []).map((one) => ({ ...one, when: "Last week" })),
  ];
  if (found.length === 0) return null;
  return (
    <Section title="Worth a look">
      <Rows>
        {found.map(({ when, student, points, reasons }) => (
          <Row
            key={`${when} ${student.username}`}
            lead={
              <PersonAvatar
                accountId={student.id}
                src={student.image}
                size={40}
              />
            }
            title={student.name}
            facts={[when, ...reasons.map((reason) => REASONS[reason])]}
          >
            <span className="font-semibold">{pointsText(points)}</span>
          </Row>
        ))}
      </Rows>
    </Section>
  );
}
