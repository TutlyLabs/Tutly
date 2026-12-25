"use client";

import { useState } from "react";
import { toast } from "@tutly/ui/toast";

import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Switch } from "@tutly/ui/switch";

import { NOTIFICATION_EVENT_LABELS } from "@/lib/notification-events";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";

type EventName = keyof typeof NOTIFICATION_EVENT_LABELS;
type Sending = RouterOutputs["notificationSettings"]["getSending"];
type TestResult = RouterOutputs["notificationSettings"]["sendTest"][number];

const TEST_RESULTS: Record<TestResult["outcome"], string> = {
  sent: "sent",
  dead: "this phone no longer accepts messages. Open the app again. For a test build, check APNS_ENVIRONMENT.",
  retry: "the push service did not answer. Try again.",
  failed: "the push service refused it. The server log has the reason.",
  "not-configured": "the credentials for this kind of phone are missing",
};
const PLATFORMS = { ANDROID: "Android", IOS: "iPhone" };
const PLATFORM_NAMES = ["ANDROID", "IOS"] as const;

export function NotificationSending() {
  const utils = api.useUtils();
  const { data } = api.notificationSettings.getSending.useQuery();
  const setSending = api.notificationSettings.setSending.useMutation({
    onSuccess: (settings) =>
      utils.notificationSettings.getSending.setData(undefined, settings),
  });
  if (!data) return null;
  const missing = PLATFORM_NAMES.filter((platform) => !data.phones[platform]);

  return (
    <section className="bg-card rounded-xl border">
      <div className="flex items-center justify-between gap-4 border-b px-4 py-3 sm:px-6">
        <div>
          <h2 className="text-foreground text-base font-semibold sm:text-lg">
            Student notifications
          </h2>
          <p className="text-muted-foreground text-sm">
            Turning this off stops everything at once. Waiting messages are
            dropped, not sent later.
          </p>
        </div>
        <Switch
          checked={data.enabled}
          disabled={setSending.isPending}
          onCheckedChange={(enabled) => setSending.mutate({ enabled })}
          aria-label="Send student notifications"
        />
      </div>
      {missing.length > 0 && (
        <p
          role="status"
          className="border-b bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:px-6 dark:bg-amber-950/40 dark:text-amber-200"
        >
          The credentials for{" "}
          {missing.map((platform) => PLATFORMS[platform]).join(" and ")} are
          missing. People with these phones are notified in the app only.
        </p>
      )}
      <Audience data={data} />
      <ul className="divide-y border-t">
        {(Object.keys(data.events) as EventName[]).map((event) => (
          <li
            key={event}
            className="flex items-center justify-between px-4 py-3 text-sm sm:px-6"
          >
            <span>
              {NOTIFICATION_EVENT_LABELS[event]}
              {(event === "DIRECT_MESSAGE" || event === "CHAT_MENTION") && (
                <span className="text-muted-foreground"> (phone only)</span>
              )}
            </span>
            <Switch
              checked={data.events[event]}
              disabled={!data.enabled || setSending.isPending}
              onCheckedChange={(enabled) =>
                setSending.mutate({ event, enabled })
              }
              aria-label={`Send: ${NOTIFICATION_EVENT_LABELS[event]}`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Audience({
  data: { everyone, testUsers, phones },
}: {
  data: Sending;
}) {
  const utils = api.useUtils();
  const [username, setUsername] = useState("");
  const setAudience = api.notificationSettings.setAudience.useMutation({
    onSuccess: (settings) => {
      utils.notificationSettings.getSending.setData(undefined, settings);
      setUsername("");
    },
    onError: (error) => toast.failed("save", error),
  });
  const sendTest = api.notificationSettings.sendTest.useMutation({
    onSuccess: (phones) => {
      if (phones.length === 0) {
        toast.check("No phone found. Sign in with the phone app first.");
      }
      for (const { platform, outcome } of phones) {
        const show = outcome === "sent" ? toast.success : toast.error;
        show(`${PLATFORMS[platform]}: ${TEST_RESULTS[outcome]}`);
      }
    },
    onError: (error) => toast.failed("send the test", error),
  });

  const names = testUsers.map((user) => user.username);
  const change = (next: { everyone?: boolean; testUsernames?: string[] }) =>
    setAudience.mutate({ everyone, testUsernames: names, ...next });

  return (
    <div className="space-y-3 px-4 py-3 text-sm sm:px-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p>Send to everyone</p>
          <p className="text-muted-foreground">
            While this is off, only the test people below receive anything.
          </p>
        </div>
        <Switch
          checked={everyone}
          disabled={setAudience.isPending}
          onCheckedChange={(value) => change({ everyone: value })}
          aria-label="Send to everyone"
        />
      </div>
      {testUsers.map((user) => (
        <div key={user.id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate">
            {user.name}{" "}
            <span className="text-muted-foreground">{user.username}</span>
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={sendTest.isPending || !(phones.ANDROID || phones.IOS)}
            onClick={() => sendTest.mutate({ userId: user.id })}
          >
            Send test
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={setAudience.isPending}
            onClick={() =>
              change({
                testUsernames: names.filter((name) => name !== user.username),
              })
            }
          >
            Remove
          </Button>
        </div>
      ))}
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          change({ testUsernames: [...names, username] });
        }}
      >
        <Input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Username of a test person"
          aria-label="Username of a test person"
        />
        <Button
          type="submit"
          variant="outline"
          disabled={!username.trim() || setAudience.isPending}
        >
          Add
        </Button>
      </form>
    </div>
  );
}
