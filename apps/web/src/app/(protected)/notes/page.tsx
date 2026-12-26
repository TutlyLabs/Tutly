"use client";

import dynamic from "next/dynamic";

import { Navigate } from "@/components/auth/Navigate";
import { useLook } from "@/lib/use-look";

const NotesComponent = dynamic(() =>
  import("./_components/Notes").then((module) => module.NotesComponent),
);

export default function NotesPage() {
  return useLook() === "new" ? (
    <Navigate to="/saved?tab=notes" />
  ) : (
    <NotesComponent />
  );
}
