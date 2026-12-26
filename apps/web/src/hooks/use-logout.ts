"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import { authClient } from "@/server/auth/client";
import { forgetSession } from "@/lib/auth/offline-session";
import { clearBearerToken } from "@/lib/bearer-token";
import { setBiometricLockEnabled } from "@/lib/biometric";
import { resetCrispSession } from "@/components/Crisp";
import { leavePlan } from "@/lib/planner/PlannerProvider";
import { pushToken } from "@/lib/push-token";
import { api } from "@/trpc/react";

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { mutateAsync: unregister } = api.deviceTokens.unregister.useMutation({
    onError: () => undefined,
  });

  return useCallback(async () => {
    await leavePlan();
    const token = pushToken.get();
    if (token) {
      await unregister({ token }).catch(() => undefined);
      pushToken.clear();
    }
    clearBearerToken();
    forgetSession();
    await setBiometricLockEnabled(false);
    queryClient.clear();
    resetCrispSession();
    await authClient.signOut();
    router.push("/sign-in");
  }, [router, queryClient, unregister]);
}
