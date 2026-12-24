import { useEffect, useRef, useState } from 'preact/hooks';

/** How long the reader has to stop before a problem is shown, or a result is read out. */
export const pause = 1000;

/**
 * A text for screen readers, which hear it when it has changed and then stayed the same for a while.
 * It belongs into an element with role="status". The text of the page as it was loaded is not said.
 */
export function useAnnouncement(text: string): string {
  const [heard, setHeard] = useState('');
  const last = useRef(text);
  useEffect(() => {
    if (text === last.current) return;
    const timer = setTimeout(() => {
      last.current = text;
      setHeard(text);
    }, pause);
    return () => clearTimeout(timer);
  }, [text]);
  return heard;
}
