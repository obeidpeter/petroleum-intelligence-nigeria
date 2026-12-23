// The view of a map that moves. While the reader drags or zooms, each frame only moves what is
// drawn. Marks and names are arranged again when the map comes to rest, or has moved far.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clamp, type Size, type View } from './view.ts';

/** After this many milliseconds without a movement the map is at rest. */
const rest = 140;
/** Until the scale has changed by this factor, the drawn marks are stretched. Nobody sees it. */
const stretch = 1.06;
/** The part of the width or height that is drawn beyond each side, and how far it can move. */
export const beyondView = 0.4;

export interface MovingView {
  /** The view of this very moment. */
  now(): View;
  /** The view for which marks and names are arranged. */
  drawn: View;
  /** For a drag, a wheel or a pinch: many small steps. */
  glide(next: View): void;
  /** For a button or a key: one step, arranged at once. */
  jump(next: View): void;
  /** Keeps the view as it is, also when the start would be another one by now. */
  stay(): void;
}

interface Options {
  size: Size;
  /** A new one changes the scale by as much. */
  zoom: number;
  /** The view for a size, until the reader has moved the map. */
  start: () => View;
  /** Puts what is drawn where it belongs now. It changes attributes and nothing else. */
  paint: (now: View, drawn: View, isMoving: boolean) => void;
}

export function useMovingView({ size, zoom, start, paint }: Options): MovingView {
  const latest = useRef({ size, paint });
  latest.current = { size, paint };
  const state = useRef<Moving | undefined>(undefined);
  const own = (state.current ??= firstOf(clamp(start(), size)));
  const [drawn, setDrawn] = useState(own.drawn);

  const paintNow = () => latest.current.paint(own.now, own.drawn, own.isGliding);
  const arrange = () => {
    cancelAnimationFrame(own.frame);
    own.frame = 0;
    own.drawn = own.now;
    setDrawn(own.now);
  };
  const stop = () => {
    clearTimeout(own.timer);
    own.isGliding = false;
    arrange();
    // Nothing is drawn again when the view is the one that was drawn last.
    paintNow();
  };
  const step = () => {
    own.frame = 0;
    if (isFar(own, latest.current.size)) arrange();
    else paintNow();
  };

  // A new size keeps the place in the middle, or shows the start again when nobody has moved it.
  const { width, height } = size;
  const isFirst = useRef(true);
  useLayoutEffect(() => {
    if (!isFirst.current) {
      const scale = (own.now.scale * zoom) / own.zoom;
      own.now = clamp(own.isMoved ? { ...own.now, scale } : start(), size);
      stop();
    }
    own.zoom = zoom;
    isFirst.current = false;
  }, [width, height, zoom]);
  // After every drawing the moved parts go back to where the drawing put them.
  useLayoutEffect(paintNow);
  useLayoutEffect(
    () => () => {
      clearTimeout(own.timer);
      cancelAnimationFrame(own.frame);
    },
    [own],
  );

  return {
    now: () => own.now,
    drawn,
    glide(next) {
      own.now = clamp(next, latest.current.size);
      own.isMoved = own.isGliding = true;
      own.frame ||= requestAnimationFrame(step);
      clearTimeout(own.timer);
      own.timer = window.setTimeout(stop, rest);
    },
    jump(next) {
      own.now = clamp(next, latest.current.size);
      own.isMoved = true;
      stop();
    },
    stay() {
      own.isMoved = true;
    },
  };
}

interface Moving {
  now: View;
  drawn: View;
  /** True once the reader or the page has moved the map. */
  isMoved: boolean;
  isGliding: boolean;
  zoom: number;
  frame: number;
  timer: number;
}

const firstOf = (view: View): Moving => ({
  now: view,
  drawn: view,
  isMoved: false,
  isGliding: false,
  zoom: 1,
  frame: 0,
  timer: 0,
});

/** True when the drawn marks are stretched too much, or when their end would come into view. */
function isFar({ now, drawn }: Moving, { width, height }: Size): boolean {
  const factor = now.scale / drawn.scale;
  const limit = beyondView * 0.9;
  return (
    factor > stretch ||
    factor < 1 / stretch ||
    Math.abs(now.x - drawn.x) * now.scale > width * limit ||
    Math.abs(now.y - drawn.y) * now.scale > height * limit
  );
}
