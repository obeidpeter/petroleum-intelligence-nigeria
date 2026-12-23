// The size of a map on the screen, and what follows from it.
import type { RefObject } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { gaps } from './cluster.ts';
import { measureIn, type MeasureText } from './text-width.ts';
import type { Size } from './view.ts';

export interface Frame extends Size {
  /** The text size of the reader, as a part of the usual 16 pixels. */
  text: number;
  /** Marks that are closer than this become one. */
  gap: number;
  measure: MeasureText;
}

const readTextSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;

export function useFrame(host: RefObject<HTMLElement | null>): Frame | undefined {
  const [frame, setFrame] = useState<Frame>();
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = measureIn(element);
    const finger = matchMedia('(pointer: coarse)');
    const read = () => {
      const [width, height] = [element.clientWidth, element.clientHeight];
      // A map in a part of the page that is not shown keeps the size that it had.
      if (!width || !height) return;
      const text = readTextSize();
      const gap = finger.matches || width < 600 ? gaps.finger : gaps.mouse;
      setFrame((last) =>
        last?.width === width && last.height === height && last.text === text && last.gap === gap
          ? last
          : { width, height, text, gap, measure },
      );
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [host]);
  return frame;
}
