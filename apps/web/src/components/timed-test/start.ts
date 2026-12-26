/** The test whose start was pressed on this page. A reload does not count. */
let started: string | null = null;

export const pressedStart = (testId: string) => {
  started = testId;
};

export const hasPressedStart = (testId: string) => started === testId;

/** In the same click, because browsers allow it only then. */
export function fillScreen() {
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  void document.documentElement.requestFullscreen().catch(() => undefined);
}

export function leaveFullScreen() {
  if (document.fullscreenElement)
    void document.exitFullscreen().catch(() => undefined);
}
