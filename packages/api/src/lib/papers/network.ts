import { BlockList, isIP } from "node:net";

/** Whether an address lies in one of the ranges, "10.4.0.0/16" or "10.4.1.7". */
export function isInNetworks(
  address: string | null,
  networks: readonly string[],
): boolean {
  if (networks.length === 0) return true;
  const version = address ? isIP(address) : 0;
  if (!address || !version) return false;

  const list = new BlockList();
  for (const network of networks) {
    const [start = "", size] = network.split("/");
    const family = isIP(start) === 6 ? "ipv6" : "ipv4";
    if (!isIP(start)) continue;
    const bits = size === undefined ? NaN : Number(size);
    const most = family === "ipv6" ? 128 : 32;
    if (size !== undefined && !(bits >= 0 && bits <= most)) continue;
    if (size === undefined) list.addAddress(start, family);
    else list.addSubnet(start, bits, family);
  }
  return list.check(address, version === 6 ? "ipv6" : "ipv4");
}
