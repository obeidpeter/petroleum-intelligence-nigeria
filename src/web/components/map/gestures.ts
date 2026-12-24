// Moves a map with the pointer: drag, wheel, and one or two fingers.
import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Point } from './view.ts';

export interface Gestures {
  /** Moves the map by so many pixels. */
  onPan(dx: number, dy: number): void;
  /** Zooms round a point of the map, in pixels from its upper left corner. */
  onZoom(factor: number, at: Point): void;
  /** A press that was no drag. */
  onPress(at: Point, target: Element): void;
  /**
   * False for a map in the middle of a page: there one finger and the wheel move the page, and two
   * fingers or Ctrl with the wheel move the map.
   */
  takesAll: boolean;
}

/** A finger never stays quite still. */
const slip = 5;

export function useGestures(svg: RefObject<SVGSVGElement | null>, gestures: Gestures): void {
  const latest = useRef(gestures);
  latest.current = gestures;
  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const fingers = new Map<number, Point>();
    let moved = 0;
    const toLocal = (event: MouseEvent): Point => {
      const { left, top } = element.getBoundingClientRect();
      return [event.clientX - left, event.clientY - top];
    };

    const down = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (!fingers.size) moved = 0;
      fingers.set(event.pointerId, toLocal(event));
    };
    const move = (event: PointerEvent) => {
      const before = fingers.get(event.pointerId);
      if (!before) return;
      // Pressed on the map and let go beside it: nothing told the map, and it must not follow now.
      if (!event.buttons) return up(event);
      const now = toLocal(event);
      const { onPan, onZoom, takesAll } = latest.current;
      const [dx, dy] = [now[0] - before[0], now[1] - before[1]];
      if (fingers.size === 1) {
        // The browser moves the page with this finger.
        if (event.pointerType === 'touch' && !takesAll) return;
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved <= slip) return;
        fingers.set(event.pointerId, now);
        // From here on the map follows, also outside of it.
        if (!element.hasPointerCapture(event.pointerId)) element.setPointerCapture(event.pointerId);
        onPan(dx, dy);
        return;
      }
      const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
      fingers.set(event.pointerId, now);
      if (!other) return;
      moved = slip + 1;
      const apart = (point: Point) => Math.hypot(point[0] - other[0], point[1] - other[1]);
      onPan(dx / 2, dy / 2);
      if (apart(before) > 1)
        onZoom(apart(now) / apart(before), [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2]);
    };
    const up = (event: PointerEvent) => {
      fingers.delete(event.pointerId);
      // A click follows at once, and is the end of a drag. The next one is a press again.
      if (!fingers.size) setTimeout(() => (moved = 0));
    };
    const press = (event: MouseEvent) => {
      if (moved <= slip && event.target instanceof Element)
        latest.current.onPress(toLocal(event), event.target);
    };
    const wheel = (event: WheelEvent) => {
      if (!latest.current.takesAll && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      // Lines or pages instead of pixels, in some browsers.
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      // A trackpad sends small steps for two fingers that move apart.
      const speed = event.ctrlKey && Math.abs(event.deltaY) < 50 ? 0.01 : 0.0016;
      latest.current.onZoom(Math.exp(-event.deltaY * unit * speed), toLocal(event));
    };
    // Two fingers belong to the map everywhere. Without this the browser would move the page.
    const touch = (event: TouchEvent) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    };

    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('click', press);
    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('touchstart', touch, { passive: false });
    element.addEventListener('touchmove', touch, { passive: false });
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.removeEventListener('click', press);
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('touchstart', touch);
      element.removeEventListener('touchmove', touch);
    };
  }, [svg]);
}
