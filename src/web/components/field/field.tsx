import type { ComponentChildren, TargetedInputEvent } from 'preact';
import { ProblemLine } from '../message/message.tsx';

interface Common {
  /** Different for every field on the page. */
  id: string;
  /** The name of the parameter in the address. */
  name: string;
  label: string;
  /** For a field whose purpose is plain from what stands around it. Screen readers still say it. */
  hideLabel?: boolean;
  hint?: ComponentChildren;
  /** What to type instead: "Type a month from January 2024 to November 2026." */
  problem?: string | undefined;
}

const describedBy = ({ id, hint, problem }: Common) =>
  [hint && `${id}-hint`, problem && `${id}-problem`].filter(Boolean).join(' ') || undefined;

/** The label above a field, and the hint and the problem below it. */
const Around = ({
  id,
  label,
  hideLabel,
  hint,
  problem,
  children,
}: Common & { children: ComponentChildren }) => (
  <div class="field">
    <label for={id} class={hideLabel ? 'sr' : 'field-label'}>
      {label}
    </label>
    {children}
    {hint && (
      <p class="field-hint" id={`${id}-hint`}>
        {hint}
      </p>
    )}
    {problem && <ProblemLine id={`${id}-problem`}>{problem}</ProblemLine>}
  </div>
);

interface TextFieldProps extends Common {
  type?: 'text' | 'search';
  value?: string | undefined;
  placeholder?: string;
  /** How many characters the page reads, such as `longest` of a words() parameter. */
  longest?: number | undefined;
  /** For a number. Phones show digits, and the number stands on the right. */
  number?: boolean;
  /** What stands before a number, such as "₦". */
  sign?: string;
  /** For an island. A plain form needs none. */
  onType?: (value: string) => void;
  /** Once the reader goes to another field. */
  onLeave?: () => void;
}

/** One line of text, or a number. */
export function TextField({
  type = 'text',
  value,
  placeholder,
  longest,
  sign,
  number = sign !== undefined,
  onType,
  onLeave,
  ...field
}: TextFieldProps) {
  const attributes = {
    class: number ? 'field-input field-input-number' : 'field-input',
    id: field.id,
    name: field.name,
    value,
    placeholder,
    maxlength: longest,
    autocomplete: 'off',
    'aria-invalid': field.problem ? true : undefined,
    'aria-describedby': describedBy(field),
    ...(onType
      ? {
          onInput: ({ currentTarget }: TargetedInputEvent<HTMLInputElement>) =>
            onType(currentTarget.value),
        }
      : {}),
    ...(onLeave ? { onBlur: onLeave } : {}),
  };
  const input =
    type === 'search' ? (
      <input {...attributes} type="search" />
    ) : (
      // A number field would drop "2,000" without a word, so this one is for text.
      <input {...attributes} type="text" inputmode={number ? 'decimal' : undefined} />
    );
  return (
    <Around {...field}>
      {sign ? (
        <span class="field-money">
          <span aria-hidden="true">{sign}</span>
          {input}
        </span>
      ) : (
        input
      )}
    </Around>
  );
}

export interface FieldOption {
  value: string;
  label: string;
}

interface SelectFieldProps extends Common {
  options: readonly (FieldOption | { group: string; options: readonly FieldOption[] })[];
  value: string;
  onPick?: (value: string) => void;
}

/** One of many options. Use Segmented for two to four. */
export function SelectField({ options, value, onPick, ...field }: SelectFieldProps) {
  const toOption = (option: FieldOption) => (
    <option value={option.value} selected={option.value === value} key={option.value}>
      {option.label}
    </option>
  );
  return (
    <Around {...field}>
      <span class="field-select">
        <select
          class="field-input"
          id={field.id}
          name={field.name}
          aria-invalid={field.problem ? true : undefined}
          aria-describedby={describedBy(field)}
          {...(onPick
            ? { value, onChange: ({ currentTarget }) => onPick(currentTarget.value) }
            : {})}
        >
          {options.map((item) =>
            'group' in item ? (
              <optgroup label={item.group} key={item.group}>
                {item.options.map(toOption)}
              </optgroup>
            ) : (
              toOption(item)
            ),
          )}
        </select>
      </span>
    </Around>
  );
}

interface CheckBoxProps {
  name: string;
  value: string;
  checked: boolean;
  /** The label. It may hold a LayerShape or a LineKey before the words. */
  children: ComponentChildren;
  /** How many records the box stands for. */
  count?: number;
  disabled?: boolean;
  onToggle?: (checked: boolean) => void;
}

export const CheckBox = ({
  name,
  value,
  checked,
  children,
  count,
  disabled,
  onToggle,
}: CheckBoxProps) => (
  <label class="field-check">
    <input
      type="checkbox"
      name={name}
      value={value}
      checked={checked}
      disabled={disabled}
      {...(onToggle ? { onChange: ({ currentTarget }) => onToggle(currentTarget.checked) } : {})}
    />
    <span class="field-check-label">{children}</span>
    {count !== undefined && <span class="field-check-count">{count}</span>}
  </label>
);

interface CheckBoxesProps {
  label: string;
  /** Below the boxes. It explains them all. */
  hint?: ComponentChildren;
  /**
   * What a form says when no box is ticked. Browsers leave such boxes out, so the page would show
   * what it begins with. Only for boxes that do not begin empty.
   */
  otherwise?: { name: string; value: string };
  children: ComponentChildren;
}

/** Boxes that belong together, such as the layers of the map. */
export const CheckBoxes = ({ label, hint, otherwise, children }: CheckBoxesProps) => (
  <fieldset>
    <legend class="field-label">{label}</legend>
    {otherwise && <input type="hidden" {...otherwise} data-live-otherwise />}
    {children}
    {hint && <p class="field-hint">{hint}</p>}
  </fieldset>
);
