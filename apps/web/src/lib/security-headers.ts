/**
 * Security response headers for the web app.
 *
 * The CSP ships in report-only mode: it never blocks a request, it only reports
 * what an enforced policy would have blocked. Set `CSP_ENFORCE=true` once the
 * reports are quiet to switch the same policy to enforcing. `CSP_REPORT_URI`,
 * if set, is where violation reports are sent.
 */

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).origin;
  } catch {
    return null;
  }
}

/**
 * The playground runs the self-hosted bundler and renders submissions. When the
 * bundler or preview origin is configured away from the app, it is added here so
 * the frame and its network calls are allowed; empty means same-origin.
 */
function previewOrigins(): string[] {
  return [
    origin(process.env.NEXT_PUBLIC_SANDPACK_BUNDLER_URL),
    origin(process.env.NEXT_PUBLIC_PREVIEW_ORIGIN),
  ].filter((value): value is string => Boolean(value));
}

// Hosts the app embeds today: class videos and CodeSandbox submissions.
const FRAME_HOSTS = [
  "https://www.youtube.com",
  "https://youtube.com",
  "https://drive.google.com",
  "https://player.vimeo.com",
  "https://codesandbox.io",
  "https://*.codesandbox.io",
];

const CONNECT_HOSTS = ["https://*.crisp.chat", "wss://*.crisp.chat"];

// Third-party scripts: the YouTube iframe player API and the Crisp chat loader.
const SCRIPT_HOSTS = ["https://www.youtube.com", "https://client.crisp.chat"];

// Crisp serves its stylesheet and fonts from this host too.
const CRISP_ASSET_HOST = "https://client.crisp.chat";

export function buildContentSecurityPolicy(): string {
  const preview = previewOrigins();
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'unsafe-inline' and 'unsafe-eval': Next injects inline bootstrap scripts
    // and the self-hosted bundler compiles with eval. Tighten with nonces when
    // the app no longer needs inline scripts.
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      "'unsafe-eval'",
      "blob:",
      ...SCRIPT_HOSTS,
      ...preview,
    ],
    "style-src": [
      "'self'",
      "'unsafe-inline'",
      "https://fonts.googleapis.com",
      CRISP_ASSET_HOST,
    ],
    "img-src": ["'self'", "data:", "blob:", "https:", "http:"],
    "font-src": [
      "'self'",
      "data:",
      "https://fonts.gstatic.com",
      CRISP_ASSET_HOST,
    ],
    "connect-src": ["'self'", "https:", "wss:", ...CONNECT_HOSTS, ...preview],
    "frame-src": ["'self'", "blob:", ...FRAME_HOSTS, ...preview],
    "worker-src": ["'self'", "blob:"],
    "child-src": ["'self'", "blob:"],
    "media-src": ["'self'", "https:", "blob:", "data:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'self'"],
  };
  const policy = Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
  const report = process.env.CSP_REPORT_URI;
  return report ? `${policy}; report-uri ${report}` : policy;
}

/** For the code of previews, which never gets the origin of the app. */
export const PREVIEW_POLICY =
  "sandbox allow-scripts allow-forms allow-modals allow-popups allow-downloads allow-pointer-lock allow-presentation; frame-ancestors 'self'";

export function cspEnforced(): boolean {
  return process.env.CSP_ENFORCE === "true";
}

const HSTS_MAX_AGE = 63072000; // two years

/** Our own hosts: tutly.in and its subdomains. A college's own domain never matches. */
export const OWN_HOST_PATTERN = "([a-z0-9-]+\\.)*tutly\\.in";

/**
 * HSTS. `includeSubDomains` and `preload` ride along only for our own hosts: on
 * a college's own apex domain they would force https on all of its other
 * subdomains for two years. Every other host gets a plain max-age.
 */
export function strictTransportSecurity(ownHost: boolean): string {
  return ownHost
    ? `max-age=${HSTS_MAX_AGE}; includeSubDomains; preload`
    : `max-age=${HSTS_MAX_AGE}`;
}

/** Headers safe on every route, assets included. HSTS is added per host in next.config. */
export const BASE_SECURITY_HEADERS: { key: string; value: string }[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=(), browsing-topics=()",
  },
];

/** The document headers: the base set plus the CSP. */
export function documentSecurityHeaders(): { key: string; value: string }[] {
  return [
    ...BASE_SECURITY_HEADERS,
    {
      key: cspEnforced()
        ? "Content-Security-Policy"
        : "Content-Security-Policy-Report-Only",
      value: buildContentSecurityPolicy(),
    },
  ];
}
