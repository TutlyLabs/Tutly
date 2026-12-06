"use client";

import { useEffect, useState } from "react";
import {
  Copy,
  ExternalLink,
  Video,
  Phone,
  Radio,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@tutly/ui/button";

interface LiveClassBannerProps {
  title: string;
  liveProvider: string | null;
  startTime: Date | null;
  endTime: Date | null;
  meetingUrl: string | null;
  meetingId: string | null;
  meetingPasscode: string | null;
  isAdmin?: boolean;
}

type LiveStatus = "upcoming" | "live" | "ended";

const getTimeRemaining = (targetDate: Date) => {
  const now = new Date().getTime();
  const target = new Date(targetDate).getTime();
  const diff = target - now;

  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0 };

  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
    minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
    seconds: Math.floor((diff % (1000 * 60)) / 1000),
  };
};

const getLiveStatus = (
  startTime: Date | null,
  endTime: Date | null,
): LiveStatus => {
  if (!startTime || !endTime) return "upcoming";
  const now = new Date();
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (now < start) return "upcoming";
  if (now >= start && now <= end) return "live";
  return "ended";
};

const formatDateTime = (date: Date | null) => {
  if (!date) return "";
  return new Date(date).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

export default function LiveClassBanner({
  liveProvider,
  startTime,
  endTime,
  meetingUrl,
  meetingId,
  meetingPasscode,
}: LiveClassBannerProps) {
  const [timeRemaining, setTimeRemaining] = useState(
    getTimeRemaining(startTime ?? new Date()),
  );
  const [status, setStatus] = useState<LiveStatus>(
    getLiveStatus(startTime, endTime),
  );

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeRemaining(getTimeRemaining(startTime ?? new Date()));
      setStatus(getLiveStatus(startTime, endTime));
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime, endTime]);

  const isZoom = liveProvider === "ZOOM";

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  };

  const handleJoinMeeting = () => {
    if (meetingUrl) {
      window.open(meetingUrl, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="text-foreground flex h-full w-full flex-col items-center justify-center px-4 py-8 text-center sm:p-10">
      <div className="mb-6 flex flex-col items-center justify-center">
        {status === "live" && (
          <>
            <div className="bg-destructive/12 text-destructive mb-3 grid size-11 place-items-center rounded-xl">
              <Radio className="size-5 animate-pulse" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight">
              Class is live
            </h2>
          </>
        )}

        {status === "upcoming" && (
          <>
            <span className="text-muted-foreground mb-3 text-sm font-medium">
              Starting soon
            </span>
            <div className="flex gap-2 sm:gap-3">
              {timeRemaining.days > 0 && (
                <div className="bg-card flex min-w-14 flex-col items-center rounded-lg border p-2 sm:p-3">
                  <span className="text-xl font-semibold tabular-nums">
                    {timeRemaining.days}
                  </span>
                  <span className="text-muted-foreground text-xs font-medium">
                    Days
                  </span>
                </div>
              )}
              <div className="bg-card flex min-w-14 flex-col items-center rounded-lg border p-2 sm:p-3">
                <span className="text-xl font-semibold tabular-nums">
                  {String(timeRemaining.hours).padStart(2, "0")}
                </span>
                <span className="text-muted-foreground text-xs font-medium">
                  Hrs
                </span>
              </div>
              <div className="bg-card flex min-w-14 flex-col items-center rounded-lg border p-2 sm:p-3">
                <span className="text-xl font-semibold tabular-nums">
                  {String(timeRemaining.minutes).padStart(2, "0")}
                </span>
                <span className="text-muted-foreground text-xs font-medium">
                  Min
                </span>
              </div>
              <div className="bg-card flex min-w-14 flex-col items-center rounded-lg border p-2 sm:p-3">
                <span className="text-xl font-semibold tabular-nums">
                  {String(timeRemaining.seconds).padStart(2, "0")}
                </span>
                <span className="text-muted-foreground text-xs font-medium">
                  Sec
                </span>
              </div>
            </div>
          </>
        )}

        {status === "ended" && (
          <>
            <div className="bg-card text-muted-foreground mb-3 grid size-11 place-items-center rounded-xl border">
              <Calendar className="size-5" />
            </div>
            <h2 className="text-foreground text-base font-semibold">
              Class ended
            </h2>
          </>
        )}
      </div>

      <div className="text-muted-foreground mb-6 flex flex-col items-center gap-1.5 text-sm">
        <div className="flex items-center gap-1.5 font-medium">
          {isZoom ? (
            <Video className="h-4 w-4" />
          ) : (
            <Phone className="h-4 w-4" />
          )}
          {isZoom ? "Zoom meeting" : "Google Meet"}
        </div>
        {startTime && (
          <div className="text-xs tabular-nums">
            {formatDateTime(startTime)}
            {endTime && ` — ${formatDateTime(endTime)}`}
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-3">
        {status !== "ended" && (meetingId || meetingPasscode) && (
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4">
            {meetingId && (
              <button
                onClick={() => copyToClipboard(meetingId, "Meeting ID")}
                className="bg-card text-muted-foreground hover:bg-accent hover:text-foreground flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors"
              >
                ID: {meetingId} <Copy className="size-3.5" />
              </button>
            )}
            {meetingPasscode && (
              <button
                onClick={() => copyToClipboard(meetingPasscode, "Passcode")}
                className="bg-card text-muted-foreground hover:bg-accent hover:text-foreground flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors"
              >
                Pass: {meetingPasscode} <Copy className="size-3.5" />
              </button>
            )}
          </div>
        )}

        {meetingUrl && status !== "ended" && (
          <Button
            onClick={handleJoinMeeting}
            variant={status === "live" ? "default" : "outline"}
            className="w-full max-w-64"
            size={status === "live" ? "default" : "sm"}
          >
            <ExternalLink />
            {status === "live" ? "Join meeting" : "Open link"}
          </Button>
        )}
      </div>
    </div>
  );
}
