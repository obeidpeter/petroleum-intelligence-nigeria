// <button data-copy="#citation"> copies the text of an element, <button data-copy="address"> the
// address of the page. With data-with-address the text ends with the address, as a citation should,
// or with the address that the attribute names.
// The result is written into the element with role="status" beside the button, or into a new one.
// data-say replaces the word "Copied.".
export default function startCopyButtons(): void {
  // One listener for the page, because a live form can bring new buttons.
  document.addEventListener('click', ({ target }) => {
    const button = target instanceof Element && target.closest<HTMLElement>('button[data-copy]');
    if (button) void copy(button);
  });
}

const clearing = new WeakMap<Element, number>();

async function copy(button: HTMLElement) {
  const { copy: from = '', say = 'Copied.' } = button.dataset;
  const status = statusOf(button);
  let message = say;
  try {
    const text =
      from === 'address' ? location.href : document.querySelector(from)?.textContent?.trim();
    if (!text) throw new RangeError(`Nothing to copy at ${from}`);
    const { withAddress } = button.dataset;
    const own = withAddress ? new URL(withAddress, location.href) : location;
    const address = withAddress === undefined ? '' : ` ${own.href}`;
    await navigator.clipboard.writeText(text + address);
  } catch (error) {
    console.warn(error);
    message = 'The browser blocked copying. Select the text instead.';
  }
  status.textContent = message;
  clearTimeout(clearing.get(status));
  clearing.set(status, setTimeout(() => (status.textContent = ''), 6000) as unknown as number);
}

function statusOf(button: HTMLElement): Element {
  const beside = button.parentElement?.querySelector('[role="status"]');
  if (beside) return beside;
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  button.after(status);
  return status;
}
