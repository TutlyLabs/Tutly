"use client";

import { useState } from "react";

import { NOTIFICATION_EVENT_LABELS } from "@/lib/notification-events";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

type EventName = keyof typeof NOTIFICATION_EVENT_LABELS;
type Sending = RouterOutputs["notificationSettings"]["getSending"];
type TestResult = RouterOutputs["notificationSettings"]["sendTest"][number];

const WHEN: Record<EventName, string> = {
  CLASS_CREATED: "When it can be watched or is planned",
  ASSIGNMENT_CREATED: "When it is added",
  ASSIGNMENT_REVIEWED: "When a mentor has marked it",
  ATTENDANCE_MISSED: "When the attendance report is added",
  DIRECT_MESSAGE: "On the phone. In Tutly they always show",
  CHAT_MENTION: "On the phone. In Tutly they always show",
  COLLEGE_NOTICE: "On the phone, when the one who writes asks for it",
};

const PLATFORMS = { ANDROID: "Android", IOS: "iPhone" };
const PROBLEMS: Record<Exclude<TestResult["outcome"], "sent">, string> = {
  dead: "This phone does not accept them any more. Open the app on it again. For a test build, check APNS_ENVIRONMENT.",
  retry: "The service that delivers them did not answer. Try again.",
  failed: "The service that delivers them refused it. The server log says why.",
  "not-configured": "Tutly has no keys for this kind of phone yet.",
};

/** Which notifications go out, and to whom. For super admins. */
export function NotificationSending() {
  const utils = api.useUtils();
  const { data, isError, refetch } =
    api.notificationSettings.getSending.useQuery();
  const setSending = api.notificationSettings.setSending.useMutation({
    onSuccess: (settings) =>
      utils.notificationSettings.getSending.setData(undefined, settings),
    onError: (error) => toast.failed("save it", error),
  });
  if (!data) {
    return isError ? (
      <Section title="Notifications to students">
        <LoadError onRetry={() => void refetch()} />
      </Section>
    ) : null;
  }

  const events = Object.keys(data.events) as EventName[];
  return (
    <>
      <Section title="Notifications to students">
        <Rows>
          <Row title="Send notifications" facts="Off drops what still waits">
            <Switch
              checked={data.enabled}
              disabled={setSending.isPending}
              onCheckedChange={(enabled) => setSending.mutate({ enabled })}
              aria-label="Send notifications"
            />
          </Row>
          <Audience data={data} />
        </Rows>
      </Section>
      <Section title="What they hear about">
        <Rows>
          {events.map((event) => (
            <Row
              key={event}
              title={NOTIFICATION_EVENT_LABELS[event]}
              facts={WHEN[event]}
            >
              <Switch
                checked={data.events[event]}
                disabled={!data.enabled || setSending.isPending}
                onCheckedChange={(enabled) =>
                  setSending.mutate({ event, enabled })
                }
                aria-label={NOTIFICATION_EVENT_LABELS[event]}
              />
            </Row>
          ))}
        </Rows>
      </Section>
    </>
  );
}

function Audience({
  data: { enabled, everyone, testUsers },
}: {
  data: Sending;
}) {
  const utils = api.useUtils();
  const [username, setUsername] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const setAudience = api.notificationSettings.setAudience.useMutation({
    onSuccess: (settings) => {
      utils.notificationSettings.getSending.setData(undefined, settings);
      setUsername("");
      setProblem(null);
    },
    onError: (error) => {
      if (error.data?.code === "NOT_FOUND") setProblem(error.message);
      else toast.failed("save it", error);
    },
  });
  const names = testUsers.map((user) => user.username);
  const change = (next: { everyone?: boolean; testUsernames?: string[] }) =>
    setAudience.mutate({ everyone, testUsernames: names, ...next });

  return (
    <>
      <Row title="Send to everyone" facts="Off: only the test people below">
        <Switch
          checked={everyone}
          disabled={!enabled || setAudience.isPending}
          onCheckedChange={(value) => change({ everyone: value })}
          aria-label="Send to everyone"
        />
      </Row>
      {testUsers.map((user) => (
        <TestPerson
          key={user.id}
          user={user}
          isBusy={setAudience.isPending}
          onRemove={() =>
            change({
              testUsernames: names.filter((name) => name !== user.username),
            })
          }
        />
      ))}
      <li className="py-3.5">
        <form
          className="flex max-w-md gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const typed = username.trim();
            if (typed)
              change({ testUsernames: [...new Set([...names, typed])] });
          }}
        >
          <Input
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              setProblem(null);
            }}
            placeholder="Username of a test person"
            aria-label="Username of a test person"
            aria-invalid={problem !== null}
            autoCapitalize="none"
            autoComplete="off"
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={!username.trim() || setAudience.isPending}
          >
            Add
          </Button>
        </form>
        {problem && (
          <p role="alert" className="text-danger pt-1.5 text-sm">
            {problem}
          </p>
        )}
      </li>
    </>
  );
}

function TestPerson({
  user,
  isBusy,
  onRemove,
}: {
  user: Sending["testUsers"][number];
  isBusy: boolean;
  onRemove: () => void;
}) {
  const [result, setResult] = useState<string[] | null>(null);
  const sendTest = api.notificationSettings.sendTest.useMutation({
    onMutate: () => setResult(null),
    onSuccess: (phones) =>
      setResult(
        phones.length === 0
          ? [
              "No phone yet. This person has to sign in with the phone app first.",
            ]
          : phones.map(({ platform, outcome }) =>
              outcome === "sent"
                ? `${PLATFORMS[platform]}: sent. It should ring now.`
                : `${PLATFORMS[platform]}: ${PROBLEMS[outcome]}`,
            ),
      ),
    onError: (error) => toast.failed("send the test", error),
  });
  return (
    <li className="py-3.25">
      <div className="flex items-center gap-3 md:gap-3.5">
        <PersonAvatar accountId={user.id} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-item truncate">{user.name}</p>
          <p className="text-muted-foreground text-small truncate">
            {user.username}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={isBusy}
          onClick={onRemove}
          aria-label={`Remove ${user.name}`}
        >
          Remove
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={sendTest.isPending}
          onClick={() => sendTest.mutate({ userId: user.id })}
          aria-label={`Send a test to ${user.name}`}
        >
          Send test
        </Button>
      </div>
      <div
        role="status"
        className="text-muted-foreground text-small md:pl-13.5"
      >
        {result?.map((line) => (
          <p key={line} className="pt-1.5">
            {line}
          </p>
        ))}
      </div>
    </li>
  );
}
