"use client";

import dynamic from "next/dynamic";

import { useLook } from "@/lib/use-look";

import { Downloads } from "./_components/Downloads";

const TodayDownloads = dynamic(() => import("./_components/TodayDownloads"));

export default function DownloadsPage() {
  return useLook() === "new" ? <Downloads /> : <TodayDownloads />;
}
