"use client";

import { useEffect, useRef, useState } from "react";

import { buildStaticPage } from "@/lib/static-page";
import { api } from "@/trpc/react";

/** The size a page is shown at before it is made smaller. */
const WIDTH = 1200;
const HEIGHT = 750;

/**
 * A plain page as it looks right now, in place of a picture. It runs only near
 * the screen and takes no clicks; "Run it" is for that.
 */
export function LiveShot({ address, id }: { address: string; id: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [isNear, setNear] = useState(false);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const near = new IntersectionObserver(
      ([entry]) => setNear(Boolean(entry?.isIntersecting)),
      { rootMargin: "300px" },
    );
    const size = new ResizeObserver(([entry]) =>
      setScale((entry?.contentRect.width ?? 0) / WIDTH),
    );
    near.observe(element);
    size.observe(element);
    return () => {
      near.disconnect();
      size.disconnect();
    };
  }, []);

  const { data: project } = api.portfolio.run.useQuery(
    { address, id },
    { enabled: isNear, staleTime: Infinity, retry: false },
  );

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden" aria-hidden>
      {isNear && project && scale > 0 && (
        <iframe
          title=""
          tabIndex={-1}
          srcDoc={buildStaticPage(project.files)}
          sandbox="allow-scripts"
          width={WIDTH}
          height={HEIGHT}
          className="animate-in fade-in-0 pointer-events-none origin-top-left bg-white duration-200"
          style={{ transform: `scale(${scale})`, maxWidth: "none" }}
        />
      )}
    </div>
  );
}
