"use client";

import { Navigate } from "@/components/auth/Navigate";
import { useLook } from "@/lib/use-look";

import { SavedList } from "./_components/SavedList";

export default function SavedPage() {
  return useLook() === "new" ? <SavedList /> : <Navigate to="/notes" />;
}
