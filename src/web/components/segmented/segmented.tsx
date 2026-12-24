import type { ComponentChildren } from 'preact';
import type { Query } from '../../../shared/links.ts';
import { SiteLink } from '../link/site-link.tsx';

interface Option {
  value: string;
  label: string;
  disabled?: boolean;
}

interface Props {
  /** The name of the parameter in the address. */
  name: string;
  /** What is being chosen. It stands above the control. */
  label: string;
  /** Two to four. Use a SelectField for more. */
  options: readonly Option[];
  value: string;
  /** Below the control. It explains what to choose. */
  hint?: ComponentChildren;
  /** For an island. Without it the control is a part of its form like any other field. */
  onPick?: (value: string) => void;
}

const lengths = (count: number) => (count === 4 ? 'segmented segmented-four' : 'segmented');

/** Two to four options of one thing, all visible. It works inside a plain form. */
export const Segmented = ({ name, label, options, value, hint, onPick }: Props) => (
  <fieldset class="segmented-field">
    <legend>{label}</legend>
    <div class={lengths(options.length)}>
      {options.map((option) => (
        <label class="segmented-option" key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            disabled={option.disabled}
            {...(onPick ? { onChange: () => onPick(option.value) } : {})}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
    {hint && <p class="segmented-hint">{hint}</p>}
  </fieldset>
);

interface LinkOption {
  label: ComponentChildren;
  to: string;
  query?: Query;
  current: boolean;
}

/** The same control when each option is an address of its own, such as a chart and its table. */
export const SegmentedLinks = ({
  label,
  options,
}: {
  label: string;
  options: readonly LinkOption[];
}) => (
  <nav class={lengths(options.length)} aria-label={label}>
    {options.map(({ label: text, to, query, current }) => (
      <SiteLink
        class="segmented-link"
        to={to}
        {...(query ? { query } : {})}
        aria-current={current ? 'true' : undefined}
        key={to + JSON.stringify(query)}
      >
        {text}
      </SiteLink>
    ))}
  </nav>
);
