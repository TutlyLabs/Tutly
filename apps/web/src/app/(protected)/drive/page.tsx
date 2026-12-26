"use client";

import dynamic from "next/dynamic";

import { useLook } from "@/lib/use-look";

import { FilesSkeleton, OwnFiles } from "./_components/OwnFiles";

const Drive = dynamic(() => import("./_components/Drive"), {
  loading: () => <FilesSkeleton />,
});

export default function DrivePage() {
  return useLook() === "new" ? <OwnFiles /> : <Drive />;
}
