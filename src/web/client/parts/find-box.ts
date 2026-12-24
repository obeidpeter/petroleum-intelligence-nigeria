// Suggests pages while a reader types into a field with data-find-box around it. The field is part
// of a form that leads to the search page. When no suggestion arrives, for whatever reason, the form
// still does.

import { askAddress, isQuestion } from '../../../shared/asking.ts';

/** What GET /api/find gives. */
interface Findings {
  results: { kind: string; name: string; href: string }[];
  /** The words as they were read, when their spelling was corrected. */
  readAs?: string;
}

/** Long enough that a word typed at once asks the server once. */
const pause = 150;
const leastLetters = 2;

export default function startFindBoxes(): void {
  for (const box of document.querySelectorAll<HTMLElement>('[data-find-box]')) {
    const input = box.querySelector('input');
    if (input) suggest(box, input);
  }
}

function suggest(box: HTMLElement, input: HTMLInputElement) {
  const list = `${input.id}-hits`;
  const hits = add(box, 'div', { class: 'find-box-hits', hidden: '' });
  const status = add(box, 'span', { class: 'sr', role: 'status' });
  const known = new Map<string, Findings>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | undefined;
  let chosen = -1;

  for (const [name, value] of Object.entries({
    role: 'combobox',
    'aria-autocomplete': 'list',
    'aria-expanded': 'false',
    'aria-controls': list,
  }))
    input.setAttribute(name, value);
  const addListbox = () =>
    add(hits, 'div', { id: list, role: 'listbox', 'aria-label': 'Suggestions' });
  // The element that the field controls is there from the start.
  addListbox();

  const words = () => input.value.trim().replace(/\s+/g, ' ');
  const options = () => [...hits.querySelectorAll<HTMLAnchorElement>('[role="option"]')];

  function close() {
    clearTimeout(timer);
    request?.abort();
    hits.hidden = true;
    status.textContent = '';
    input.setAttribute('aria-expanded', 'false');
    choose(-1);
  }

  /** Marks an option. The focus stays in the field, so the reader can go on typing. */
  function choose(place: number) {
    chosen = place;
    for (const [at, option] of options().entries())
      option.setAttribute('aria-selected', String(at === place));
    const option = options()[place];
    if (option) input.setAttribute('aria-activedescendant', option.id);
    else input.removeAttribute('aria-activedescendant');
    option?.scrollIntoView({ block: 'nearest' });
  }

  function show({ results, readAs }: Findings) {
    const typed = words();
    const canAsk = isQuestion(typed);
    const note = readAs
      ? `Suggestions for “${readAs}”`
      : results.length || canAsk
        ? ''
        : `Nothing found for “${typed}” so far`;
    hits.replaceChildren();
    if (note) add(hits, 'p', { class: 'find-box-note' }, note);
    const listbox = addListbox();
    listbox.hidden = !results.length && !canAsk;
    if (canAsk) {
      const option = add(listbox, 'a', { href: askAddress(typed) });
      add(option, 'span', {}, `Ask “${typed}”`);
      add(option, 'small', {}, 'Question');
    }
    for (const { name, kind, href } of results) {
      const option = add(listbox, 'a', { href });
      add(option, 'span', {}, name);
      add(option, 'small', {}, kind);
    }
    if (results.length) {
      const { action } = input.form ?? {};
      const href = `${action ?? ''}?${new URLSearchParams({ [input.name]: typed }).toString()}`;
      add(listbox, 'a', { href, class: 'find-box-all' }, 'All results');
    }
    for (const [at, option] of [...listbox.children].entries())
      for (const [name, value] of Object.entries({
        id: `${list}-${at}`,
        role: 'option',
        tabindex: '-1',
      }))
        option.setAttribute(name, value);
    hits.hidden = false;
    input.setAttribute('aria-expanded', String(!listbox.hidden));
    choose(-1);
    const all = results.length + Number(canAsk);
    const count = all === 1 ? 'One suggestion' : `${all} suggestions`;
    status.textContent = all ? [note, count].filter(Boolean).join('. ') : note;
  }

  async function look() {
    const typed = words();
    if (typed.length < leastLetters) return close();
    request?.abort();
    // An address stands in logs, and a question belongs in none. The page /ask answers it.
    if (isQuestion(typed)) return show({ results: [] });
    const current = (request = new AbortController());
    try {
      const findings = known.get(typed) ?? (await fetchFindings(typed, current.signal));
      known.set(typed, findings);
      // The reader may have gone on while the answer was on its way.
      if (typed === words() && document.activeElement === input) show(findings);
    } catch {
      // A newer request has taken its place, or there is no connection. The form still works.
      if (request === current) close();
    }
  }

  // Also while a word is being composed: the keyboards of Android compose every word.
  input.addEventListener('input', () => {
    clearTimeout(timer);
    if (words().length < leastLetters) close();
    else timer = setTimeout(() => void look(), pause);
  });

  input.addEventListener('keydown', (event) => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const all = options();
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (hits.hidden) return void look();
        // The field itself is a stop on the way round, with what the reader has typed.
        const stops = all.length + 1;
        const step = event.key === 'ArrowDown' ? 1 : -1;
        return choose(((chosen + 1 + step + stops) % stops) - 1);
      }
      case 'Enter': {
        const option = hits.hidden ? undefined : all[chosen];
        if (!option) return;
        event.preventDefault();
        return option.click();
      }
      case 'Escape':
        if (hits.hidden) return;
        // Otherwise the browser would empty the field as well.
        event.preventDefault();
        return close();
    }
  });

  // A press on a suggestion must not take the focus out of the field: that would close the list.
  hits.addEventListener('mousedown', (event) => event.preventDefault());
  input.addEventListener('blur', close);
  // The Back button can show the page as it was left.
  addEventListener('pagehide', close);
  // The script can arrive after the first letters.
  if (document.activeElement === input && input.value !== input.defaultValue) void look();
}

async function fetchFindings(words: string, signal: AbortSignal): Promise<Findings> {
  const response = await fetch(`/api/find?q=${encodeURIComponent(words)}`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { results, readAs } = (await response.json()) as Findings;
  // Only pages of this site: "//other.example" is another one.
  return {
    results: results.filter(({ href }) => /^\/(?![/\\])/.test(href)),
    ...(readAs ? { readAs } : {}),
  };
}

function add<Name extends keyof HTMLElementTagNameMap>(
  parent: Element,
  name: Name,
  attributes: Record<string, string>,
  text = '',
): HTMLElementTagNameMap[Name] {
  const element = document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.textContent = text;
  parent.append(element);
  return element;
}
