import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Route } from './route.ts';

/** The navigation as a drawer, which it is on narrow screens. A change of page closes it. */
export function useDrawer(route: Route | undefined) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const dismiss = () => {
    setOpen(false);
    button.current?.focus();
  };

  useLayoutEffect(() => setOpen(false), [route]);
  useLayoutEffect(() => {
    if (open) sidebar.current?.querySelector<HTMLElement>('[aria-current]')?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    addEventListener('keydown', closeOnEscape);
    return () => removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return { open, button, sidebar, toggle: () => setOpen(!open), dismiss };
}
