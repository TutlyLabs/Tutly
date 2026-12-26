import { getPreviewUrl } from "@/lib/constants";
import { isCapacitorBuild } from "@/lib/native";

/** The phone app has no public pages and opens the website for them. */
const website = () => (isCapacitorBuild ? getPreviewUrl() : "");

export const publicPath = (address: string) => `${website()}/u/${address}`;

export const runPath = (address: string, id: string) =>
  `${publicPath(address)}/run/${id}`;

export const workPath = (address: string, id: string) =>
  `${publicPath(address)}/${id}`;

/** The whole address, for sharing. */
export const shareUrl = (address: string, id?: string) =>
  `${getPreviewUrl()}/u/${address}${id ? `/${id}` : ""}`;

export const certificatePath = (number: string) =>
  `${website()}/certificate/${number}`;
