"use client";

import { OwnerOnly } from "@/components/track/OwnerOnly";

import TrackersPage from "./_components/TrackersPage";

export default function Page() {
  return (
    <OwnerOnly>
      <TrackersPage />
    </OwnerOnly>
  );
}
