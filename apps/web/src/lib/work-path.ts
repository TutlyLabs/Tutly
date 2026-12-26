import { getPreviewUrl } from "@/lib/constants";
import { isCapacitorBuild } from "@/lib/native";

/** The phone app has no public pages and opens the website for them. */
export const publicPath = (address: string) =>
  `${isCapacitorBuild ? getPreviewUrl() : ""}/u/${address}`;

export const runPath = (address: string, id: string) =>
  `${publicPath(address)}/run/${id}`;
