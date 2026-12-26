"use client";

import dynamic from "next/dynamic";

import { useLook } from "@/lib/use-look";

import { NotesSkeleton, OwnNotes } from "./_components/OwnNotes";

const NotesComponent = dynamic(
  () => import("./_components/Notes").then((module) => module.NotesComponent),
  { loading: () => <NotesSkeleton /> },
);

export default function NotesPage() {
  return useLook() === "new" ? <OwnNotes /> : <NotesComponent />;
}
