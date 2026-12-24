import { useLayoutEffect, type RefObject } from "react";

/**
 * Shrinks an element's font size until its one line fits its parent.
 * Runs again when `text` changes, when the window is resized, and when the
 * web fonts arrive (they are wider than the fallback).
 */
export function useFitText(ref: RefObject<HTMLElement | null>, text: string): void {
  useLayoutEffect(() => {
    const fit = () => {
      const element = ref.current;
      if (!element?.parentElement) return;
      element.style.fontSize = "";
      const room = element.parentElement.clientWidth;
      const base = parseFloat(getComputedStyle(element).fontSize);
      const wide = element.scrollWidth;
      if (wide > room && wide > 0 && base > 0) {
        element.style.fontSize = `${Math.floor((base * room) / wide)}px`;
      }
    };

    fit();
    let cancelled = false;
    document.fonts?.ready.then(() => !cancelled && fit());
    window.addEventListener("resize", fit);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", fit);
    };
  }, [ref, text]);
}
