import type { NextConfig } from "next";
import path from "path";

import {
  documentSecurityHeaders,
  OWN_HOST_PATTERN,
  PREVIEW_POLICY,
  strictTransportSecurity,
} from "./src/lib/security-headers";

const isCapacitor = process.env.NEXT_PUBLIC_BUILD_TARGET === "capacitor";

const nextConfig: NextConfig = {
  output: isCapacitor ? "export" : "standalone",
  ...(isCapacitor
    ? {}
    : { outputFileTracingRoot: path.join(__dirname, "../..") }),

  // Do not advertise the framework.
  poweredByHeader: false,

  typescript: { ignoreBuildErrors: true },
  serverExternalPackages: ["bullmq", "harfbuzzjs", "ioredis"],

  ...(isCapacitor
    ? {}
    : {
        experimental: {
          serverActions: {
            allowedOrigins: ["learn.tutly.in", "localhost:3000"],
          },
        },
        async rewrites() {
          return [
            { source: "/sandpack", destination: "/preview/relay.html" },
            { source: "/sandpack/", destination: "/preview/relay.html" },
          ];
        },
        async headers() {
          return [
            {
              // Every document and asset carries the base protections; the CSP
              // rides along and is report-only until CSP_ENFORCE is set.
              source: "/:path*",
              headers: documentSecurityHeaders(),
            },
            {
              // includeSubDomains + preload only for our own hosts. A college
              // pointing its own domain here gets a plain max-age, so we never
              // force https across the rest of that domain for two years.
              source: "/:path*",
              has: [{ type: "host", value: OWN_HOST_PATTERN }],
              headers: [
                {
                  key: "Strict-Transport-Security",
                  value: strictTransportSecurity(true),
                },
              ],
            },
            {
              source: "/:path*",
              missing: [{ type: "host", value: OWN_HOST_PATTERN }],
              headers: [
                {
                  key: "Strict-Transport-Security",
                  value: strictTransportSecurity(false),
                },
              ],
            },
            {
              // The profile pages carry noindex in the metadata and this header;
              // there is no robots.txt disallow, so a crawler still fetches the
              // page and sees the noindex instead of being blocked from it.
              source: "/u/:path*",
              headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
            },
            {
              source: "/.well-known/apple-app-site-association",
              headers: [
                { key: "Content-Type", value: "application/json" },
                { key: "Cache-Control", value: "public, max-age=3600" },
              ],
            },
            {
              source: "/.well-known/assetlinks.json",
              headers: [
                { key: "Content-Type", value: "application/json" },
                { key: "Cache-Control", value: "public, max-age=3600" },
              ],
            },
            {
              // Pictures from `public` only: a wider rule would also cover
              // private files served by the API. They keep their name, so the
              // browser asks again once a day, without waiting for the answer.
              source:
                "/:folder(integrations|orgs)?/:name([^/]+\\.(?:png|jpg|jpeg|svg|webp))",
              headers: [
                {
                  key: "Cache-Control",
                  value: "public, max-age=86400, stale-while-revalidate=604800",
                },
              ],
            },
            {
              source: "/sandpack/static/:path*",
              headers: [
                {
                  key: "Cache-Control",
                  value: "public, max-age=31536000, immutable",
                },
                { key: "Access-Control-Allow-Origin", value: "*" },
              ],
            },
            {
              source: "/sandpack/:path*",
              headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
            },
            {
              // Previews run on their own: also opened directly, nothing in
              // this folder gets the origin of the app.
              source: "/sandpack/:path+",
              headers: [
                { key: "Content-Security-Policy", value: PREVIEW_POLICY },
              ],
            },
          ];
        },
      }),

  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
};

export default nextConfig;
