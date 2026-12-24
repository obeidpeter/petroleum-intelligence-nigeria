import { useLayoutEffect, useRef } from 'preact/hooks';

type Find = () => HTMLElement | SVGElement | null | undefined;

/**
 * Moves the focus once the next render of this component is on the page. Needed when the render
 * moves or disables the control that was pressed, because the browser then drops the focus.
 */
export function useFocusAfterRender(): (find: Find) => void {
  const pending = useRef<Find | undefined>(undefined);
  useLayoutEffect(() => {
    pending.current?.()?.focus();
    pending.current = undefined;
  });
  return (find) => {
    pending.current = find;
  };
}
