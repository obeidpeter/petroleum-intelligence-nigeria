// Brings the islands of a page to life. The worker has written their HTML, so a page can be read
// before this runs, and also when it never does.
import type { ComponentType } from 'preact';
import loaders from './islands.gen.ts';
import { keepTyped } from './typed.ts';

type Load = () => Promise<{ default: ComponentType<object> }>;

/**
 * How far from the screen a part with when="visible" starts to load. Until the reader scrolls, only
 * what is on the screen does, because many never go further than that.
 */
const margins = { atFirst: '0px', later: '600px 0px' };

/** The end of each island that has started, or that waits to be seen. */
const ends = new WeakMap<HTMLElement, () => void>();

const hostsIn = (root: ParentNode) => root.querySelectorAll<HTMLElement>('[data-island]');

export function startIslands(root: ParentNode): void {
  for (const link of root.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"][media]'))
    link.media = 'all';
  for (const host of hostsIn(root)) {
    if (ends.has(host)) continue;
    // A print does not wait for a part that has not started, and would show it without its amounts.
    const { when, reads } = host.dataset;
    const isAskedFor = reads !== undefined && location.hash.startsWith(reads);
    if (when === 'visible' && !isAskedFor) whenNear(host, () => start(host));
    else start(host);
  }
}

/** For islands that are about to leave the page. Their timers and listeners end. */
export function stopIslands(root: ParentNode): void {
  for (const host of hostsIn(root)) {
    ends.get(host)?.();
    ends.delete(host);
  }
}

function whenNear(host: HTMLElement, action: () => void) {
  const end = () => {
    observer.disconnect();
    removeEventListener('scroll', reachFurther);
    for (const name of ['focusin', 'pointerdown']) host.removeEventListener(name, now);
  };
  const now = () => {
    end();
    action();
  };
  const watch = (rootMargin: string) => {
    const own = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) now();
      },
      { rootMargin },
    );
    own.observe(host);
    return own;
  };
  const reachFurther = () => {
    observer.disconnect();
    observer = watch(margins.later);
  };
  let observer = watch(scrollY > 0 ? margins.later : margins.atFirst);
  addEventListener('scroll', reachFurther, { once: true, passive: true });
  // The keyboard can reach a part before it is scrolled to.
  for (const name of ['focusin', 'pointerdown']) host.addEventListener(name, now);
  ends.set(host, end);
}

function start(host: HTMLElement) {
  let ended = false;
  let clear: (() => void) | undefined;
  ends.set(host, () => {
    ended = true;
    clear?.();
  });

  const run = async () => {
    const name = host.dataset['island'] ?? '';
    const load = (loaders as unknown as Record<string, Load | undefined>)[name];
    if (!load) throw new RangeError(`There is no island ${name}`);
    const props = JSON.parse(host.nextElementSibling?.textContent ?? '') as object;
    const [{ default: part }, preact] = await Promise.all([
      load(),
      // eslint-disable-next-line no-restricted-syntax -- a page without islands needs no Preact
      import('./draw.tsx'),
    ]);
    if (ended) return;

    // Kept in case the part breaks now or later.
    const written = host.cloneNode(true);
    const putBack = keepTyped(host);
    let broken = false;
    clear = () => preact.clear(host);
    preact.draw(host, part, props, (error) => {
      if (broken) return;
      broken = true;
      // Once Preact has finished with the elements.
      queueMicrotask(() => {
        if (ended) return;
        preact.clear(host);
        clear = undefined;
        host.replaceChildren(...written.childNodes);
        fail(host, error);
      });
    });
    if (broken) return;
    putBack();
    host.setAttribute('data-ready', '');
  };
  run().catch((error: unknown) => {
    if (!ended) fail(host, error);
  });
}

/** The part stays as the worker wrote it, without the controls that need a script. */
function fail(host: HTMLElement, error: unknown) {
  console.error(error);
  host.removeAttribute('data-ready');
  host.setAttribute('data-failed', '');
  const note = document.createElement('p');
  note.className = 'island-problem';
  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'button';
  again.textContent = 'Load the page again';
  again.addEventListener('click', () => location.reload());
  note.append(
    'The script of this part did not load, so it does not follow what you change here. ',
    again,
  );
  host.append(note);
}
