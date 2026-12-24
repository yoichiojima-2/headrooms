import { useLayoutEffect, useState, type RefObject } from "react";

const FALLBACK = 350;
const NARROWEST = 260;

/** The element's width in whole pixels, kept up to date as the window is resized. */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(FALLBACK);

  useLayoutEffect(() => {
    const measure = () => setWidth(Math.max(NARROWEST, Math.round(ref.current?.clientWidth || FALLBACK)));
    measure();

    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 120);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [ref]);

  return width;
}
