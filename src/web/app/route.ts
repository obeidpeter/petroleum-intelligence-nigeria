import { useLayoutEffect, useState } from 'preact/hooks';
import type { Page } from './page.ts';
import { homePage, pages } from './pages.ts';

export interface Route {
  page: Page;
  detail: string | undefined;
  /** 0 for the address the visitor arrived at, and one more after each change. */
  visit: number;
}

function readAddress(): Omit<Route, 'visit'> {
  const [path, detail] = location.hash.replace(/^#/, '').split('/');
  return { page: pages.find((page) => page.path === path) ?? homePage, detail };
}

/** The page the address asks for. Undefined until `ready`, because no page can be shown before. */
export function useRoute(ready: boolean): Route | undefined {
  const [route, setRoute] = useState<Route>();
  useLayoutEffect(() => {
    if (!ready) return;
    setRoute({ ...readAddress(), visit: 0 });
    const follow = () =>
      setRoute((previous) => ({ ...readAddress(), visit: (previous?.visit ?? 0) + 1 }));
    addEventListener('hashchange', follow);
    return () => removeEventListener('hashchange', follow);
  }, [ready]);
  return route;
}
