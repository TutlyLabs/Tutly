import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { setOutboundDefaults } = await import("./server/outbound-defaults");
    setOutboundDefaults();
    const { startInstrumentation } = await import("./server/instrumentation");
    await startInstrumentation();
    const { startJobs } = await import("@tutly/api/jobs/start");
    startJobs();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logRequestError } = await import("./server/instrumentation");
    logRequestError(error, request, context);
  }
};
