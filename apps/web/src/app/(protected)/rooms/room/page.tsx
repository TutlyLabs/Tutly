"use client";

import { WithRooms } from "@/components/rooms/WithRooms";

import RoomPage from "../_components/RoomPage";

export default function Page() {
  return (
    <WithRooms>
      <RoomPage />
    </WithRooms>
  );
}
