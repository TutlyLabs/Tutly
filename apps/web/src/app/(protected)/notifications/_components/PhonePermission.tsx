"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";

import { isNative } from "@/lib/native";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { toast } from "@tutly/ui/toast";

type Permission = "granted" | "denied" | "prompt";

const load = async () =>
  (await import("@capacitor/push-notifications")).PushNotifications;

/** Only inside the phone app, and only until the person has decided. */
export function PhonePermission() {
  const [permission, setPermission] = useState<Permission>("granted");
  const [isAsking, setAsking] = useState(false);

  useEffect(() => {
    if (!isNative()) return;
    let isGone = false;
    void load()
      .then((push) => push.checkPermissions())
      .then(({ receive }) => {
        if (isGone) return;
        setPermission(
          receive === "granted" || receive === "denied" ? receive : "prompt",
        );
      })
      .catch(() => undefined);
    return () => {
      isGone = true;
    };
  }, []);

  if (permission === "granted") return null;

  const ask = async () => {
    setAsking(true);
    try {
      const push = await load();
      const { receive } = await push.requestPermissions();
      if (receive === "granted") {
        await push.register();
        setPermission("granted");
        toast.done("This phone gets them now");
      } else {
        setPermission("denied");
      }
    } catch (error) {
      toast.failed("turn them on", error);
    } finally {
      setAsking(false);
    }
  };

  return (
    <Panel title="Get them on this phone">
      <p className="text-muted-foreground text-small">
        {permission === "denied"
          ? "They are blocked. Allow them in the settings of your phone, under Tutly."
          : "New classes, marks and messages reach you when Tutly is closed."}
      </p>
      {permission === "prompt" && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          disabled={isAsking}
          onClick={() => void ask()}
        >
          <Bell />
          Turn on
        </Button>
      )}
    </Panel>
  );
}
