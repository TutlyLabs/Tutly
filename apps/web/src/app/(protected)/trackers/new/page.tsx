"use client";

import { OwnerOnly } from "@/components/track/OwnerOnly";

import { TrackerForm } from "../_components/TrackerForm";

export default function Page() {
  return (
    <OwnerOnly>
      <TrackerForm />
    </OwnerOnly>
  );
}
