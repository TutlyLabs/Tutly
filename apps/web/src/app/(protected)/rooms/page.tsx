"use client";

import { WithRooms } from "@/components/rooms/WithRooms";

import RoomsPage from "./_components/RoomsPage";

export default function Page() {
  return (
    <WithRooms>
      <RoomsPage />
    </WithRooms>
  );
}
