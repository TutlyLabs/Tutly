import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { REQUEST_ID_HEADER, resolveRequestId } from "@tutly/logger/request-id";

import { buildCorsHeaders, isTrustedOrigin } from "@/lib/cors";

const CORS_PATH_RE = /^\/api\//;

export function proxy(request: NextRequest) {
  const url = new URL(request.url);
  const requestId = resolveRequestId(request.headers.get(REQUEST_ID_HEADER));
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);

  const next = () => {
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    response.headers.set(REQUEST_ID_HEADER, requestId);
    return response;
  };

  if (CORS_PATH_RE.test(url.pathname)) {
    const origin = request.headers.get("origin");
    if (!origin || !isTrustedOrigin(origin)) return next();

    const corsHeaders = buildCorsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new NextResponse(null, { status: 204, headers: corsHeaders });
    }

    const response = next();
    for (const [k, v] of Object.entries(corsHeaders)) {
      response.headers.set(k, v);
    }
    return response;
  }

  requestHeaders.set("x-url", request.url);
  return next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
