export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { setOutboundDefaults } = await import("./server/outbound-defaults");
    setOutboundDefaults();
  }
}
