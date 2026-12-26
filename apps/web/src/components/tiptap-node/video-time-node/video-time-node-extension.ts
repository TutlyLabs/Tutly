import { mergeAttributes, Node } from "@tiptap/react";

import { formatDurationSeconds } from "@tutly/utils";

const ATTRIBUTE = "data-video-time";

/** A moment of the video in a note. It holds the second, not a link. */
export const VideoTime = Node.create({
  name: "videoTime",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      second: {
        default: 0,
        parseHTML: (element) => Number(element.getAttribute(ATTRIBUTE)) || 0,
        renderHTML: ({ second }) => ({ [ATTRIBUTE]: String(second) }),
      },
    };
  },
  parseHTML() {
    return [{ tag: `time[${ATTRIBUTE}]` }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "time",
      mergeAttributes(HTMLAttributes, {
        class:
          "bg-track cursor-pointer rounded-md px-1.5 py-0.5 text-[0.8125rem] font-semibold tabular-nums",
      }),
      formatDurationSeconds(Number(node.attrs.second)),
    ];
  },
  renderText: ({ node }) => formatDurationSeconds(Number(node.attrs.second)),
});

/** The second of a clicked time, `null` for everything else. */
export function clickedSecond(target: EventTarget | null) {
  if (!(target instanceof Element)) return null;
  const value = target.closest(`[${ATTRIBUTE}]`)?.getAttribute(ATTRIBUTE);
  return value === undefined || value === null ? null : Number(value);
}
