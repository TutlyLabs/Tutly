import { NextResponse } from "next/server";

import { health } from "@/server/health";

export const dynamic = "force-dynamic";

const version = process.env.APP_VERSION ?? "dev";

const probes = {
  live: async () => ({ ok: true, status: "ok", checks: {} }),
  ready: health.ready,
  startup: health.startup,
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ probe: string }> },
) {
  const { probe } = await params;
  if (!Object.hasOwn(probes, probe)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const { ok, status, checks } = await probes[probe as keyof typeof probes]();
  return NextResponse.json(
    { status, version, checks },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
