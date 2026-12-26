"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { useLook } from "@/lib/use-look";

const OfflineClass = dynamic(() => import("../_components/OfflineClass"));
const TodayOfflinePlayer = dynamic(
  () => import("../_components/TodayOfflinePlayer"),
);

export default function OfflinePlayerPage() {
  const videoId = useSearchParams().get("videoId");
  return useLook() === "new" ? (
    <OfflineClass key={videoId} videoId={videoId} />
  ) : (
    <TodayOfflinePlayer />
  );
}
