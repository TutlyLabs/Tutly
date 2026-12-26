"use client";

import { OwnerOnly } from "@/components/track/OwnerOnly";

import TrackerPage from "../_components/TrackerPage";

export default function Page() {
  return (
    <OwnerOnly>
      <TrackerPage />
    </OwnerOnly>
  );
}
