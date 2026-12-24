// How much room a chart has. Only the browser knows, so a chart is drawn after its first effect.
import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { axisText, type TextWidth } from './drawing.ts';

export interface Size {
  width: number;
  /** The size of the reader's text: 1 is usual. */
  rem: number;
  textWidth: TextWidth;
}

/** The width of an A4 page between its margins, as base.css sets them for print. */
const paperWidth = 688;
/** Between small plots. */
const gap = 16;

/**
 * The room in the first element with this class, now and after every change. Undefined until the
 * first effect, and as long as the chart is hidden. For print it is the width of the paper.
 */
export function useSize(chart: RefObject<HTMLElement | null>, part: string): Size | undefined {
  const [size, setSize] = useState<Size>();
  // Not a layout effect: the first drawing of the browser must stay the one of the worker.
  useEffect(() => {
    const root = chart.current;
    if (!root) return;
    const measure = () => {
      const width = root.querySelector(part)?.clientWidth ?? 0;
      const rem = rootSize();
      if (width < 100) return;
      setSize((known) =>
        known?.width === width && known.rem === rem
          ? known
          : { width, rem, textWidth: textWidthOf(root, rem) },
      );
    };
    const toPaper = () => {
      // chart.css sets four plots side by side there.
      const width = root.querySelector('.chart-panels') ? (paperWidth - 3 * gap) / 4 : paperWidth;
      setSize({ width, rem: 1, textWidth: textWidthOf(root, 1) });
    };
    measure();
    // The height changes with the size of the text, also when the width stays.
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    addEventListener('beforeprint', toPaper);
    addEventListener('afterprint', measure);
    return () => {
      observer.disconnect();
      removeEventListener('beforeprint', toPaper);
      removeEventListener('afterprint', measure);
    };
  }, [chart, part]);
  return size;
}

const rootSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

/** Measures texts as the page writes them. */
export function textWidthOf(element: Element, rem: number): TextWidth {
  const paper = document.createElement('canvas').getContext('2d');
  const family = getComputedStyle(element).fontFamily;
  return (text, strong) => {
    if (!paper) return text.length * axisText * rem * 0.56;
    paper.font = fontOf(family, rem, strong);
    return paper.measureText(text).width;
  };
}

/** The font of a text in a chart, as a canvas wants it. */
export const fontOf = (family: string, rem: number, strong = false): string =>
  `${strong ? 600 : 400} ${axisText * rem}px ${family}`;
