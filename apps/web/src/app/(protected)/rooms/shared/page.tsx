"use client";

import { WithRooms } from "@/components/rooms/WithRooms";

import Invited from "../_components/Invited";

export default function Page() {
  return (
    <WithRooms>
      <Invited />
    </WithRooms>
  );
}
