// Filters that work while the reader types. The page that the form leads to is loaded in the
// background, and its results take the place of the ones on this page. The worker does all the
// filtering, so a page has no code for it. See components/live-form/live-form.tsx.
import { startIslands, stopIslands } from '../islands.ts';
import { replaceNotices, showAddress } from '../../lib/shown-address.ts';

/** How long to wait for the next letter. */
const pause = 200;
/** After this long without an answer the reader is told that one is on its way. */
const patience = 600;

export default function startLiveForms(): void {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-live-form]'))
    startForm(form);
}

/** What belongs to another part of the page, as the worker read it from the address. */
const keptValues = (form: HTMLFormElement) =>
  new Map(
    [...form.querySelectorAll<HTMLInputElement>('[data-live-kept]')].map(({ name, value }) => [
      name,
      value,
    ]),
  );

/** The address that the form leads to, without the fields that are empty. */
function addressOf(form: HTMLFormElement): string {
  const kept = keptValues(form);
  const query = new URLSearchParams();
  for (const [name, value] of new FormData(form))
    if (typeof value === 'string' && value.trim() && !kept.has(name))
      query.append(name, value.trim());
  // What a group of boxes says when none is ticked. The worker does not mind it beside the others.
  for (const { name, value } of form.querySelectorAll<HTMLInputElement>('[data-live-otherwise]')) {
    const ticked = query.getAll(name).filter((other) => other !== value);
    if (!ticked.length) continue;
    query.delete(name);
    for (const other of ticked) query.append(name, other);
  }
  return new URL(form.action).pathname + toText(query);
}

/**
 * The same address with what other parts of the page have put into it. A value that the worker had
 * to replace is still there from the first address, `opened`. What the page shows takes its place.
 */
function withKept(address: string, form: HTMLFormElement, opened: URLSearchParams): string {
  const { pathname, searchParams } = new URL(address, location.origin);
  const current = new URLSearchParams(location.search);
  for (const [name, read] of keptValues(form)) {
    const value = current.get(name);
    if (value === null) continue;
    const shown = value === opened.get(name) ? read : value;
    if (shown) searchParams.append(name, shown);
  }
  return pathname + toText(searchParams) + behindAddress(form);
}

/** What an island keeps behind the "#", such as "#quotes=land:5". A place on the page goes. */
const valuesOfIslands = () => (location.hash.includes('=') ? location.hash : '');

/** What stands behind the address: the values of an island, or the part of the page with the form. */
const behindAddress = (form: HTMLFormElement) => valuesOfIslands() || new URL(form.action).hash;

function toText(query: URLSearchParams): string {
  const text = query.toString().replace(/%2C/g, ',');
  return text && `?${text}`;
}

const isTicked = (field: unknown): field is HTMLInputElement =>
  field instanceof HTMLInputElement && /^(checkbox|radio)$/.test(field.type);
const isWritten = (field: unknown): field is HTMLInputElement | HTMLSelectElement =>
  (field instanceof HTMLInputElement && field.type !== 'hidden') ||
  field instanceof HTMLSelectElement;

function startForm(form: HTMLFormElement) {
  const results = () => document.getElementById(form.dataset['liveForm'] ?? '');
  const part = (name: string, page: ParentNode = form) =>
    page.querySelector(`[data-live-part="${name}"]`);
  const problem = form.querySelector<HTMLElement>('[data-live-problem]');
  if (!results()) return; // The form still works like any other.

  // What the results on the page belong to: the fields as the worker wrote them.
  const written = form.cloneNode(true) as HTMLFormElement;
  written.reset();
  let shown = addressOf(written);
  const opened = new URLSearchParams(location.search);
  let count = part('count')?.textContent ?? '';
  let request: AbortController | undefined;
  let timer: number | undefined;

  /** Asks for the results that fit the fields, or for the ones at an address of the same page. */
  const update = async (address?: string) => {
    clearTimeout(timer);
    // An older answer must never take the place of a newer one.
    request?.abort();
    request = undefined;
    const wanted = address ?? addressOf(form);
    if (wanted === shown) return settle();

    const current = (request = new AbortController());
    results()?.setAttribute('aria-busy', 'true');
    const slow = setTimeout(() => {
      results()?.setAttribute('data-live-stale', '');
      say(form.dataset['liveWaiting'] ?? '');
    }, patience);
    try {
      const response = await fetch(wanted, { signal: current.signal });
      if (!response.ok) throw new Error(`${response.status} for the results`);
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (!replaceResults(page)) throw new Error('The answer has no results');
      if (address) takeFields(page);
      shown = addressOf(form);
      const names = [
        ...form.querySelectorAll<HTMLInputElement>('[name]:not([data-live-kept])'),
      ].map(({ name }) => name);
      showAddress(withKept(wanted, form, opened), names);
      replaceNotices(names, page);
      document.title = page.title;
      settle();
    } catch (error) {
      if (request !== current) return; // Another change came first.
      console.warn(error);
      // The browser says itself what is wrong with a page that a link leads to.
      if (address) return location.assign(address);
      results()?.removeAttribute('data-live-stale');
      say('');
      if (problem) problem.hidden = false;
    } finally {
      clearTimeout(slow);
      if (request === current) {
        request = undefined;
        results()?.removeAttribute('aria-busy');
      }
    }
  };

  /** The results fit the fields. */
  const settle = () => {
    results()?.removeAttribute('aria-busy');
    results()?.removeAttribute('data-live-stale');
    say(count);
    if (problem) problem.hidden = true;
  };

  /** Screen readers say each change of this text. */
  const say = (text: string) => {
    const place = part('count');
    if (place && place.textContent !== text) place.textContent = text;
  };

  const replaceResults = (page: Document): boolean => {
    const here = results();
    const there = here && page.getElementById(here.id);
    if (!here || !there) return false;
    const hadFocus = here !== document.activeElement && here.contains(document.activeElement);
    stopIslands(here);
    here.replaceChildren(...there.childNodes);
    startIslands(here);
    if (hadFocus) {
      // The link that had the focus is gone. The keyboard goes on from the start of the list.
      here.tabIndex = -1;
      here.focus({ preventScroll: true });
    }
    count = part('count', page)?.textContent ?? '';
    part('clear')?.replaceChildren(...(part('clear', page)?.childNodes ?? []));
    return true;
  };

  /** Every field as it is on another copy of this page. */
  const takeFields = (page: Document) => {
    const there = page.querySelector<HTMLFormElement>(
      `form[data-live-form="${form.dataset['liveForm']}"]`,
    );
    const others = [...(there?.elements ?? [])];
    for (const field of form.elements) {
      const same = others.find(
        (other) =>
          other.tagName === field.tagName &&
          other.getAttribute('name') === field.getAttribute('name') &&
          (!isTicked(field) || (isTicked(other) && other.value === field.value)),
      );
      if (isTicked(field)) field.checked = isTicked(same) && same.checked;
      else if (isWritten(field)) field.value = isWritten(same) ? same.value : '';
    }
  };

  const updateSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(update, pause) as unknown as number;
  };
  form.addEventListener('input', (event) => {
    // Half a character of a language that is written with several keys is no search word.
    if (!(event as InputEvent).isComposing) updateSoon();
  });
  form.addEventListener('compositionend', updateSoon);
  form.addEventListener('change', updateSoon);
  // The link back to the start, and one in the results to other values of the form, work on this page
  // too. So the keyboard stays where the results are, and the page does not jump.
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element && event.target.closest('a');
    if (!link || !(part('clear')?.contains(link) || results()?.contains(link))) return;
    const { pathname, hash } = new URL(form.action);
    if (link.pathname !== pathname || (link.hash && link.hash !== hash)) return;
    // A list can share its address with another page, and says in a hidden field that it is the list.
    const query = new URLSearchParams(link.search);
    const own = form.querySelectorAll<HTMLInputElement>('[type="hidden"]:not([data-live-kept])');
    if ([...own].some(({ name, value }) => query.get(name) !== value)) return;
    // What an island keeps behind the "#" stays, also in another tab.
    link.hash = behindAddress(form);
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void update(link.pathname + link.search).then(() => {
      // The link is gone. In its place is the count, which is read out.
      const count = part('count') as HTMLElement | null;
      const place = count?.classList.contains('sr') ? results() : count;
      if (!place) return;
      place.tabIndex = -1;
      place.focus({ preventScroll: true });
    });
  });
  form.addEventListener('submit', (event) => {
    // After a failure the browser opens the address itself, which says what is wrong.
    if (event.submitter?.hasAttribute('data-live-retry')) return;
    event.preventDefault();
    void update();
  });
  // The reader may have typed before this script arrived. And after the Back button the browser
  // fills in the fields as they were, some time after the page has loaded.
  addEventListener('pageshow', () => void update());
  void update();
}
