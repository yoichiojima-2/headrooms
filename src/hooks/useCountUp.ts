import { useEffect, useRef, useState } from "react";

const DURATION_MS = 1100;

/**
 * The number to show while a figure counts up to `target` on first appearance,
 * from 60% of it. If the target changes, the count stops and the target shows.
 */
export function useCountUp(target: number): number {
  const firstTarget = useRef(target);
  const [progress, setProgress] = useState(1);

  useEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still || !window.requestAnimationFrame) return;

    let frame = 0;
    let startedAt: number | null = null;
    const step = (now: number) => {
      startedAt ??= now;
      const elapsed = Math.min(1, (now - startedAt) / DURATION_MS);
      setProgress(elapsed);
      if (elapsed < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  if (progress >= 1 || target !== firstTarget.current) return target;
  const eased = 1 - (1 - progress) ** 3;
  return target * (0.6 + 0.4 * eased);
}
