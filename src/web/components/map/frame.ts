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
  /** 1 on the screen. On paper it is smaller, so that the same part of the map has room. */
  zoom: number;
}

/** A sheet of A4 between its margins, in pixels of a style sheet. */
const paper = { width: 700, height: 460 };

const readTextSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;

export function useFrame(host: RefObject<HTMLElement | null>): Frame | undefined {
  const [frame, setFrame] = useState<Frame>();
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = measureIn(element);
    const finger = matchMedia('(pointer: coarse)');
    const read = (isPrinted = false) => {
      const screen = { width: element.clientWidth, height: element.clientHeight };
      // A map in a part of the page that is not shown keeps the size that it had.
      if (!screen.width || !screen.height) return;
      const isCut = isPrinted && screen.width > paper.width;
      const width = isCut ? paper.width : screen.width;
      const height = isCut ? Math.min(paper.height, screen.height) : screen.height;
      const zoom = width / screen.width;
      const text = readTextSize();
      const gap = finger.matches || width < 600 ? gaps.finger : gaps.mouse;
      setFrame((last) =>
        last?.width === width && last.height === height && last.text === text && last.gap === gap
          ? last
          : { width, height, text, gap, measure, zoom },
      );
    };
    read();
    const observer = new ResizeObserver(() => read(matchMedia('print').matches));
    observer.observe(element);
    // The names and the marks are arranged again for a page of paper, and the browser prints that.
    const print = () => read(true);
    const goBack = () => read();
    addEventListener('beforeprint', print);
    addEventListener('afterprint', goBack);
    return () => {
      observer.disconnect();
      removeEventListener('beforeprint', print);
      removeEventListener('afterprint', goBack);
    };
  }, [host]);
  return frame;
}
