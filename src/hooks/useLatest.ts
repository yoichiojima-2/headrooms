import { useCallback, useRef, useState } from "react";

/**
 * State that can also be read right after it is set, before the next render.
 * The page's actions run across awaits and timers, where a plain state value
 * would be the one from the render that started them.
 */
export function useLatest<T>(initial: T | (() => T)): [value: T, set: (next: T) => void, latest: () => T] {
  const [value, setValue] = useState(initial);
  const ref = useRef(value);
  const set = useCallback((next: T) => {
    ref.current = next;
    setValue(next);
  }, []);
  const latest = useCallback(() => ref.current, []);
  return [value, set, latest];
}
