import { useEffect, useState } from "react";

/** How much of the page the keyboard of a phone covers, in pixels. */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const measure = () =>
      setInset(
        Math.max(
          0,
          Math.round(window.innerHeight - view.height - view.offsetTop),
        ),
      );
    measure();
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
    };
  }, []);
  return inset;
}
