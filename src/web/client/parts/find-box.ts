// The names that fit what the reader types in the header, as a list below the field. The arrows move
// in it, Enter opens what is marked, and Escape closes it. Without anything marked, Enter leads to
// the search page, as it does without this.

/** How long to wait for the next letter. */
const pause = 150;

interface Hit {
  kind: string;
  name: string;
  /** An address of this site. */
  href: string;
}

export default function startFindBoxes(): void {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-find]')) {
    const field = form.querySelector('input');
    if (field) suggest(form, field);
  }
}

function suggest(form: HTMLFormElement, field: HTMLInputElement) {
  const list = document.createElement('div');
  list.className = 'header-hits';
  list.id = `${field.id}-hits`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Suggestions');
  list.hidden = true;
  const count = document.createElement('p');
  count.className = 'sr';
  count.setAttribute('role', 'status');
  form.append(list, count);

  field.setAttribute('role', 'combobox');
  field.setAttribute('aria-autocomplete', 'list');
  field.setAttribute('aria-controls', list.id);
  field.setAttribute('aria-expanded', 'false');

  let request: AbortController | undefined;
  let timer: number | undefined;
  /** The place of the marked one, or -1. */
  let marked = -1;
  const options = () => [...list.querySelectorAll<HTMLAnchorElement>('[role="option"]')];

  const mark = (place: number) => {
    marked = place;
    for (const [index, option] of options().entries()) {
      option.setAttribute('aria-selected', String(index === place));
      if (index === place) field.setAttribute('aria-activedescendant', option.id);
    }
    if (place < 0) field.removeAttribute('aria-activedescendant');
  };

  const show = (hits: readonly Hit[]) => {
    list.replaceChildren(...hits.map(toOption));
    list.hidden = !hits.length;
    field.setAttribute('aria-expanded', String(!list.hidden));
    count.textContent = hits.length
      ? `${hits.length} ${hits.length === 1 ? 'suggestion' : 'suggestions'}`
      : '';
    mark(-1);
  };

  const toOption = ({ kind, name, href }: Hit, index: number) => {
    const option = document.createElement('a');
    option.id = `${list.id}-${index}`;
    option.href = href;
    // The focus stays in the field, and the arrows move the mark.
    option.tabIndex = -1;
    option.setAttribute('role', 'option');
    const kindName = document.createElement('small');
    kindName.textContent = kind;
    option.append(name, ' ', kindName);
    return option;
  };

  const close = () => {
    clearTimeout(timer);
    request?.abort();
    show([]);
  };

  const update = async () => {
    // An older answer must never take the place of a newer one.
    request?.abort();
    const words = field.value.trim();
    if (!words) return close();
    const current = (request = new AbortController());
    try {
      const response = await fetch(`/api/find?${new URLSearchParams({ q: words }).toString()}`, {
        signal: current.signal,
      });
      if (!response.ok) throw new Error(`${response.status} for the suggestions`);
      const { results } = (await response.json()) as { results: Hit[] };
      if (request === current) show(results);
    } catch (error) {
      // The field works as a form without suggestions, so the reader need not hear of it.
      if (request !== current || current.signal.aborted) return;
      console.warn(error);
      show([]);
    }
  };

  field.addEventListener('input', (event) => {
    if ((event as InputEvent).isComposing) return;
    clearTimeout(timer);
    timer = setTimeout(() => void update(), pause) as unknown as number;
  });
  field.addEventListener('keydown', (event) => {
    if (list.hidden) return;
    const last = options().length - 1;
    if (event.key === 'ArrowDown') mark(marked < last ? marked + 1 : -1);
    else if (event.key === 'ArrowUp') mark(marked < 0 ? last : marked - 1);
    // Another press of Escape empties the field, which the browser does by itself.
    else if (event.key === 'Escape') close();
    else if (event.key === 'Enter' && marked >= 0) options()[marked]?.click();
    else return;
    event.preventDefault();
  });
  // Otherwise the press would take the focus from the field, and the list would be gone before it
  // is followed.
  list.addEventListener('pointerdown', (event) => event.preventDefault());
  list.addEventListener('mousedown', (event) => event.preventDefault());
  field.addEventListener('blur', close);
  // The Back button can show the page as it was left.
  addEventListener('pagehide', close);
}
