import { getPreviewUrl } from "@/lib/constants";
import { isNative } from "@/lib/native";
import { shareUrl } from "@/lib/native-files";

/** The full address: the phone app runs on one of its own and has no pages. */
export const profileUrl = (address: string) =>
  `${getPreviewUrl()}/u/${address}`;

/** Copies a link. Where the phone app may not do that, it offers to share it. */
export async function copyLink(url: string): Promise<"copied" | "shared"> {
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch (error) {
    if (!isNative()) throw error;
    await shareUrl({ url });
    return "shared";
  }
}
