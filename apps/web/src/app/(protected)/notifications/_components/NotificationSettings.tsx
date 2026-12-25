"use client";

import { Settings2 } from "lucide-react";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { Switch } from "@tutly/ui/switch";

import { NOTIFICATION_EVENT_LABELS } from "@/lib/notification-events";
import { api } from "@/trpc/react";

const CHANNELS = [
  { key: "inApp", channel: "NOTIFICATION", label: "In the app" },
  { key: "push", channel: "PUSH", label: "On my phone" },
] as const;

export function NotificationSettings() {
  const utils = api.useUtils();
  const { data } = api.notificationSettings.getMine.useQuery();
  const setMine = api.notificationSettings.setMine.useMutation({
    onSettled: () => utils.notificationSettings.getMine.invalidate(),
  });

  const change = (
    event: keyof typeof NOTIFICATION_EVENT_LABELS,
    { key, channel }: (typeof CHANNELS)[number],
    enabled: boolean,
  ) => {
    utils.notificationSettings.getMine.setData(
      undefined,
      (current) =>
        current && {
          ...current,
          events: current.events.map((row) =>
            row.event === event
              ? {
                  ...row,
                  [key]: enabled,
                  ...(key === "inApp" && !enabled && { push: false }),
                }
              : row,
          ),
        },
    );
    setMine.mutate({ event, channel, enabled });
  };

  if (!data || data.events.length === 0) return null;
  const channels = CHANNELS.filter(({ key }) => key !== "push" || data.phones);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5">
          <Settings2 className="h-3.5 w-3.5" />
          Settings
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Notification settings</DialogTitle>
          <DialogDescription>
            {data.phones
              ? "Phone notifications are held at night and arrive in the morning."
              : "Choose what you are told about in the app."}
          </DialogDescription>
        </DialogHeader>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground text-xs">
              <th scope="col" className="pb-2 text-left font-medium">
                Tell me about
              </th>
              {channels.map(({ key, label }) => (
                <th
                  key={key}
                  scope="col"
                  className="pb-2 text-center font-medium"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.events.map((row) => (
              <tr key={row.event} className="border-t">
                <th scope="row" className="py-3 text-left font-normal">
                  {NOTIFICATION_EVENT_LABELS[row.event]}
                </th>
                {channels.map((channel) => (
                  <td key={channel.key} className="py-3 text-center">
                    <Switch
                      checked={row[channel.key]}
                      disabled={channel.key === "push" && !row.inApp}
                      onCheckedChange={(enabled) =>
                        change(row.event, channel, enabled)
                      }
                      aria-label={`${NOTIFICATION_EVENT_LABELS[row.event]}, ${channel.label.toLowerCase()}`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </DialogContent>
    </Dialog>
  );
}
