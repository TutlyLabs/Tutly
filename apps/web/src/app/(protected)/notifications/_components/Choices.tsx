"use client";

import { Bell, Smartphone } from "lucide-react";

import { NOTIFICATION_EVENT_LABELS } from "@/lib/notification-events";
import { api } from "@/trpc/react";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

export const useChoices = () => api.notificationSettings.getMine.useQuery();

const PLACES = [
  { key: "inApp", channel: "NOTIFICATION", label: "in Tutly", Icon: Bell },
  { key: "push", channel: "PUSH", label: "on your phone", Icon: Smartphone },
] as const;

/** What somebody hears about, and where. Saved with every switch. */
export function Choices() {
  const utils = api.useUtils();
  const { data } = useChoices();
  const setMine = api.notificationSettings.setMine.useMutation({
    onError: (error) => toast.failed("save it", error),
    onSettled: () => utils.notificationSettings.getMine.invalidate(),
  });
  if (!data) return null;

  const change = (
    event: keyof typeof NOTIFICATION_EVENT_LABELS,
    { key, channel }: (typeof PLACES)[number],
    enabled: boolean,
  ) => {
    utils.notificationSettings.getMine.setData(
      undefined,
      (current) =>
        current && {
          ...current,
          events: current.events.map((row) =>
            row.event !== event
              ? row
              : {
                  ...row,
                  [key]: enabled,
                  // Off in Tutly is off on the phone as well.
                  ...(key === "inApp" && !enabled && { push: false }),
                },
          ),
        },
    );
    setMine.mutate({ event, channel, enabled });
  };
  const places = PLACES.filter(({ key }) => key === "inApp" || data.phones);

  return (
    <table className="w-full">
      {data.phones && (
        <thead>
          <tr>
            <td />
            {places.map(({ key, label, Icon }) => (
              <th key={key} scope="col" className="w-14 pb-1">
                <Icon
                  className="text-muted-foreground ml-auto size-4.5 -translate-x-1.75"
                  aria-hidden
                />
                <span className="sr-only">{label}</span>
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {data.events.map((row) => (
          <tr key={row.event} className="border-line border-t first:border-0">
            <th
              scope="row"
              className="py-3 text-left text-[0.9375rem] font-[550]"
            >
              {NOTIFICATION_EVENT_LABELS[row.event]}
            </th>
            {places.map((place) => (
              <td key={place.key} className="w-14 py-3 text-right">
                <Switch
                  checked={row[place.key]}
                  disabled={place.key === "push" && !row.inApp}
                  onCheckedChange={(enabled) =>
                    change(row.event, place, enabled)
                  }
                  aria-label={`${NOTIFICATION_EVENT_LABELS[row.event]}, ${place.label}`}
                  className="align-middle"
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ChoicesNote({ className }: { className?: string }) {
  const { data } = useChoices();
  return (
    <p className={cn("text-muted-foreground text-small", className)}>
      {data?.phones
        ? "Your phone stays quiet from ten at night. In the morning you get one message."
        : "They show here and under the bell."}
    </p>
  );
}
