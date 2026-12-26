"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { isNative } from "@/lib/native";
import { phonePush } from "@/lib/phone-push";
import { pushToken } from "@/lib/push-token";
import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";

const load = async () =>
  (await import("@capacitor/push-notifications")).PushNotifications;

/** The switch for the phone the app runs on. Null in a browser. */
export function useThisPhone() {
  const isWanted = useSyncExternalStore(
    phonePush.watch,
    phonePush.isOn,
    () => true,
  );
  const [permission, setPermission] = useState<string | null>(null);
  const { mutate: unregister } = api.deviceTokens.unregister.useMutation();

  useEffect(() => {
    if (!isNative()) return;
    let isGone = false;
    void load()
      .then((push) => push.checkPermissions())
      .then(({ receive }) => !isGone && setPermission(receive))
      .catch(() => undefined);
    return () => {
      isGone = true;
    };
  }, []);

  if (permission === null) return null;
  return {
    isOn: isWanted && permission === "granted",
    /** Only the settings of the phone can change that. */
    isBlocked: permission === "denied",
    turn: async (isOn: boolean) => {
      if (!isOn) {
        const token = pushToken.get();
        if (token) unregister({ token });
        pushToken.clear();
        phonePush.turn(false);
        return;
      }
      try {
        const { receive } = await (await load()).requestPermissions();
        setPermission(receive);
        // Registering is done by `PushNotifications`, which listens to this.
        if (receive === "granted") phonePush.turn(true);
      } catch (error) {
        toast.failed("turn them on", error);
      }
    },
  };
}
