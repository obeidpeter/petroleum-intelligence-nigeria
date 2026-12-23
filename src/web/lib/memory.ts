import { useState } from 'preact/hooks';

/** Holds state that outlives the page using it, until the browser reloads. */
export interface Memory<T> {
  current: T;
}

/**
 * State that is still there when the visitor comes back to the page. `open` may change it once,
 * when the page opens. Only one component at a time may use a memory.
 */
export function useMemory<T extends object>(
  memory: Memory<T>,
  open: (remembered: T) => T = (remembered) => remembered,
): [state: T, update: (changes: Partial<T>) => void] {
  const [state, setState] = useState(() => (memory.current = open(memory.current)));
  const update = (changes: Partial<T>) => {
    memory.current = { ...memory.current, ...changes };
    setState(memory.current);
  };
  return [state, update];
}
