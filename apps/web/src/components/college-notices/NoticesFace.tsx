import { Megaphone } from "lucide-react";

/** The sign of the notices, in the same tile as the courses. */
export const NoticesFace = ({ size = 44 }: { size?: number }) => (
  <span
    className="bg-logo-tile inline-grid shrink-0 place-items-center rounded-[27%] text-[#17181c]"
    style={{ width: size, height: size }}
  >
    <Megaphone size={size * 0.5} aria-hidden />
  </span>
);
