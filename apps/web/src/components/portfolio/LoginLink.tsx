"use client";

import Link from "next/link";

import { useClientSession } from "@/lib/auth/client";
import { Button } from "@tutly/ui/button";

export function LoginLink() {
  const { data, isPending } = useClientSession();
  if (isPending || data?.user) return null;
  return (
    <Button asChild variant="secondary">
      <Link href="/sign-in">Log in</Link>
    </Button>
  );
}
