"use client";

import { useEffect } from "react";

import { haptics } from "@/lib/haptics";
import { isNative } from "@/lib/native";
import { onToast } from "@tutly/ui/toast";

export default function HapticsToastBridge() {
  useEffect(() => {
    if (!isNative()) return;
    return onToast((kind) => {
      if (kind === "working") return;
      void haptics.notify(kind === "done" ? "success" : "error");
    });
  }, []);

  return null;
}
