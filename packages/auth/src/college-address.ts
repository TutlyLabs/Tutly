import type { Db } from "@tutly/db";

/**
 * The address of a college, for a page there that asks its own address. A page
 * of one address never speaks for another.
 */
export async function collegeOrigin(
  db: Db,
  request: Request | undefined,
  { baseURL, isSecure }: { baseURL: string; isSecure: boolean },
): Promise<string[]> {
  const origin = request?.headers.get("origin");
  const host = request?.headers.get("host")?.toLowerCase();
  if (!origin || !host || !URL.canParse(origin)) return [];
  const from = new URL(origin);
  if (from.host !== host || from.origin === new URL(baseURL).origin) return [];
  if (isSecure && (from.protocol !== "https:" || from.port)) return [];
  const domain = await db.organizationDomain.findUnique({
    where: { domain: from.hostname, status: "ACTIVE" },
    select: { id: true },
  });
  return domain ? [from.origin] : [];
}
