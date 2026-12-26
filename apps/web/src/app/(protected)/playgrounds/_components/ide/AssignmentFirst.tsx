"use client";

import { useEffect, useRef } from "react";

import { useIDE } from "./ideStore";

/** Opens what there is to do, once, in place of the list of files. */
export function AssignmentFirst() {
  const { setSidebarActive, setSidebarVisible } = useIDE();
  const isDone = useRef(false);
  useEffect(() => {
    // Choosing it a second time would close it again.
    if (isDone.current) return;
    isDone.current = true;
    setSidebarActive("assignment");
    setSidebarVisible(true);
  }, [setSidebarActive, setSidebarVisible]);
  return null;
}
