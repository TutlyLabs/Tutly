"use client";

import type { LucideIcon } from "lucide-react";
import {
  BellOff,
  Check,
  ClipboardList,
  Megaphone,
  MessageCircle,
  Play,
  Smartphone,
} from "lucide-react";

import type { RouterOutputs } from "@/trpc/react";
import { useThisPhone } from "@/components/notices/use-this-phone";
import { useHeading } from "@/components/shell/heading";
import { api } from "@/trpc/react";
import { LoadError } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

type Mine = RouterOutputs["notificationSettings"]["getMine"];
type Kind = Mine["kinds"][number]["kind"];

const KINDS: Record<Kind, { Icon: LucideIcon; title: string; text: string }> = {
  classes: {
    Icon: Play,
    title: "New classes",
    text: "And recordings of classes you missed",
  },
  assignments: {
    Icon: ClipboardList,
    title: "Assignments",
    text: "When there is a new one",
  },
  marks: {
    Icon: Check,
    title: "Marks",
    text: "When your mentor has looked at your work",
  },
  messages: {
    Icon: MessageCircle,
    title: "Messages and mentions",
    text: "Direct messages, and @your name",
  },
  college: {
    Icon: Megaphone,
    title: "College notices",
    text: "What your college writes to you and others",
  },
};

/** "10:00 pm" from the minutes after midnight. */
const clock = (minutes: number) => {
  const hour = Math.floor(minutes / 60);
  const rest = String(minutes % 60).padStart(2, "0");
  return `${hour % 12 || 12}:${rest} ${hour < 12 ? "am" : "pm"}`;
};

export function NoticeSettings() {
  useHeading("Notification settings", "/notifications");
  const utils = api.useUtils();
  const thisPhone = useThisPhone();
  const { data, isError, refetch } =
    api.notificationSettings.getMine.useQuery();
  const saving = {
    onError: (error: unknown) => toast.failed("save it", error),
    onSettled: () => utils.notificationSettings.getMine.invalidate(),
  };
  const setKind = api.notificationSettings.setKind.useMutation(saving);
  const setQuiet = api.notificationSettings.setQuiet.useMutation(saving);
  /** The switch moves at once, not when the server has answered. */
  const change = (next: (mine: Mine) => Mine) =>
    utils.notificationSettings.getMine.setData(
      undefined,
      (mine) => mine && next(mine),
    );

  return (
    <div className="mx-auto max-w-[73.5rem] lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <h1 className="sr-only">Notification settings</h1>
      <div className="min-w-0">
        {isError && !data && <LoadError onRetry={() => void refetch()} />}
        {!data && !isError && <SettingsSkeleton />}
        {data?.phones && (
          <>
            <Section title="On your phone" className="mt-0">
              <Rows>
                {thisPhone && (
                  <Choice
                    Icon={Smartphone}
                    title="When Tutly is closed"
                    text={
                      thisPhone.isBlocked
                        ? "Blocked. Allow them in the settings of your phone, under Tutly"
                        : "They show like any other message"
                    }
                    isOn={thisPhone.isOn}
                    disabled={thisPhone.isBlocked}
                    onChange={(isOn) => void thisPhone.turn(isOn)}
                  />
                )}
                <Choice
                  Icon={BellOff}
                  title={`Quiet from ${clock(data.quiet.start)} to ${clock(data.quiet.end)}`}
                  text="They wait until the morning"
                  isOn={data.quiet.isOn}
                  onChange={(isOn) => {
                    change((mine) => ({
                      ...mine,
                      quiet: { ...mine.quiet, isOn },
                    }));
                    setQuiet.mutate({ isOn });
                  }}
                />
              </Rows>
            </Section>
            <Section title="What reaches you">
              <Rows>
                {data.kinds.map(({ kind, isOn }) => (
                  <Choice
                    key={kind}
                    {...KINDS[kind]}
                    isOn={isOn}
                    onChange={(now) => {
                      change((mine) => ({
                        ...mine,
                        kinds: mine.kinds.map((row) =>
                          row.kind === kind ? { ...row, isOn: now } : row,
                        ),
                      }));
                      setKind.mutate({ kind, isOn: now });
                    }}
                  />
                ))}
              </Rows>
            </Section>
          </>
        )}
      </div>
      <aside className={data?.phones ? "max-lg:mt-9" : undefined}>
        {data && (
          <Panel title="Always here">
            <p className="text-muted-foreground">
              {data.phones
                ? "Everything stays behind the bell, whatever you switch off."
                : "Everything stands behind the bell. Notifications on the phone come later."}
            </p>
          </Panel>
        )}
      </aside>
    </div>
  );
}

function Choice({
  Icon,
  title,
  text,
  isOn,
  disabled,
  onChange,
}: {
  Icon: LucideIcon;
  title: string;
  text: string;
  isOn: boolean;
  disabled?: boolean;
  onChange: (isOn: boolean) => void;
}) {
  return (
    <Row
      lead={
        <RowMark>
          <Icon aria-hidden />
        </RowMark>
      }
      title={title}
      facts={text}
    >
      <Switch
        checked={isOn}
        disabled={disabled}
        onCheckedChange={onChange}
        aria-label={title}
      />
    </Row>
  );
}

function SettingsSkeleton() {
  return (
    <div aria-busy className="space-y-6 pt-10">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex items-center gap-3.5">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="ml-auto h-5 w-9 rounded-full" />
        </div>
      ))}
    </div>
  );
}
