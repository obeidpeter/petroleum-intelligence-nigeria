// <button data-copy="#citation"> copies the text of an element, <button data-copy="address"> the
// address of the page. With data-with-address the text ends with the address, as a citation should,
// or with the address that the attribute names.
// The result is written into the element with role="status" beside the button, or into a new one.
// data-say replaces the word "Copied.". When a browser does not let a page copy, a field with the
// same text appears there, already selected.
export default function startCopyButtons(): void {
  // One listener for the page, because a live form can bring new buttons.
  document.addEventListener('click', ({ target }) => {
    const button = target instanceof Element && target.closest<HTMLElement>('button[data-copy]');
    if (button) void copy(button);
  });
}

const clearing = new WeakMap<Element, number>();

async function copy(button: HTMLElement) {
  const { copy: from = '', say = 'Copied.', withAddress } = button.dataset;
  const text =
    from === 'address' ? location.href : document.querySelector(from)?.textContent?.trim();
  if (!text) throw new RangeError(`Nothing to copy at ${from}`);
  const { href } = withAddress ? new URL(withAddress, location.href) : location;
  const wanted = withAddress === undefined ? text : `${text} ${href}`;
  const status = statusOf(button);
  clearTimeout(clearing.get(status));
  try {
    await navigator.clipboard.writeText(wanted);
    fields.get(status)?.remove();
    status.textContent = say;
    clearing.set(status, setTimeout(() => (status.textContent = ''), 6000) as unknown as number);
  } catch (error) {
    console.warn(error);
    status.textContent = 'The browser does not let this page copy. Copy the selected text here.';
    offer(wanted, status);
  }
}

const fields = new WeakMap<Element, HTMLTextAreaElement>();

/** Shows the text in a field after the message, selected, so that a key or the menu copies it. */
function offer(text: string, status: Element) {
  const field = fields.get(status) ?? document.createElement('textarea');
  fields.set(status, field);
  field.className = 'field-input button-to-copy';
  field.readOnly = true;
  field.setAttribute('aria-label', 'Text to copy');
  field.rows = Math.min(6, Math.ceil(text.length / 40));
  field.value = text;
  status.after(field);
  field.select();
  field.focus();
}

function statusOf(button: HTMLElement): Element {
  const beside = button.parentElement?.querySelector('[role="status"]');
  if (beside) return beside;
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  button.after(status);
  return status;
}
