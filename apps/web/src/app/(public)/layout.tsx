"use client";

import "@/styles/globals.css";
import { usePathname } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isPending } = useAuthSession();
  const isReset = usePathname().startsWith("/reset-password");
  const isOAuthLogin =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("sig");
  if (!isPending && user && !isOAuthLogin && !isReset)
    return <Navigate to="/dashboard" />;

  return children;
}
