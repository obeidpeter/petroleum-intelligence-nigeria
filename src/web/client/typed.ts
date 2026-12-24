// A script can arrive long after the reader has started to type. What is in the fields by then must
// not be lost, and the part has to hear about it.

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const isTick = (field: Field): field is HTMLInputElement =>
  field instanceof HTMLInputElement && (field.type === 'checkbox' || field.type === 'radio');

/** True when the field is not as the worker wrote it. */
function isChanged(field: Field): boolean {
  if (field instanceof HTMLSelectElement) {
    const options = [...field.options];
    // Without a chosen option in the HTML, the browser picks the first.
    if (!field.multiple && !options.some((option) => option.defaultSelected))
      return field.selectedIndex > 0;
    return options.some((option) => option.selected !== option.defaultSelected);
  }
  return isTick(field)
    ? field.checked !== field.defaultChecked
    : field.value !== field.defaultValue;
}

/** True when a field below an element has something that the reader typed or chose. */
export const hasTyped = (root: ParentNode): boolean =>
  [...root.querySelectorAll<Field>('input, textarea, select')].some(isChanged);

/**
 * Notes what the reader has changed in the fields below an element. The result puts it back after
 * the element was drawn again, and tells the part about it as if it had just been typed.
 */
export function keepTyped(root: HTMLElement): () => void {
  const kept = [...root.querySelectorAll<Field>('input, textarea, select')]
    .filter(
      (field) => isChanged(field) && !(isTick(field) && field.type === 'radio' && !field.checked),
    )
    .map((field) => ({
      field,
      value: field.value,
      checked: isTick(field) && field.checked,
      chosen: field instanceof HTMLSelectElement ? [...field.options].map((o) => o.selected) : [],
      cursor:
        field instanceof HTMLTextAreaElement && field === document.activeElement
          ? ([field.selectionStart, field.selectionEnd] as const)
          : undefined,
    }));
  return () => {
    for (const { field, value, checked, chosen, cursor } of kept) {
      if (!field.isConnected) continue;
      if (field instanceof HTMLSelectElement)
        chosen.forEach((selected, index) => {
          const option = field.options[index];
          if (option) option.selected = selected;
        });
      else if (isTick(field)) field.checked = checked;
      // Setting the same text again would move the cursor.
      else if (field.value !== value) {
        field.value = value;
        if (cursor) field.setSelectionRange(...cursor);
      }
      for (const name of ['input', 'change'])
        field.dispatchEvent(new Event(name, { bubbles: true }));
    }
  };
}
