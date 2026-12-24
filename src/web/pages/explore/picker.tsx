import { useEffect, useRef, useState } from 'preact/hooks';
import { formatPeriodSpan } from '../../../shared/periods.ts';
import { Button } from '../../components/button/button.tsx';
import { CheckBox, CheckBoxes } from '../../components/field/field.tsx';
import type { Choice } from './choices.ts';
import { mostMeasures } from './parameters.ts';

interface Props {
  choices: readonly Choice[];
  chosen: readonly string[];
  onChange: (chosen: readonly string[]) => void;
  /** The reader has finished and wants to see the figures. */
  onDone: () => void;
}

/**
 * All measures by group, each with what it means. It opens and closes without a script. Then the
 * button at its end sends the form.
 */
export function Picker({ choices, chosen, onChange, onDone }: Props) {
  const root = useRef<HTMLDetailsElement>(null);
  // Without a script nobody counts, and a box that cannot be ticked would keep a reader from
  // exchanging one of four.
  const [canCount, setCanCount] = useState(false);
  useEffect(() => setCanCount(true), []);
  const close = () => {
    if (root.current) root.current.open = false;
  };
  const isFull = canCount && chosen.length >= mostMeasures;
  const groups = [...new Set(choices.map(({ group }) => group))];
  return (
    <details
      class="explore-picker"
      ref={root}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !root.current?.open) return;
        event.preventDefault();
        close();
        root.current.querySelector('summary')?.focus();
      }}
    >
      <summary class="button explore-picker-button">
        {chosen.length
          ? `Change measures (${chosen.length} of ${mostMeasures})`
          : 'Choose measures'}
      </summary>
      <div class="explore-panel">
        <div class="explore-groups">
          {groups.map((group) => (
            <CheckBoxes label={group} key={group}>
              {choices
                .filter((choice) => choice.group === group)
                .map(({ id, name, about, unit, first, last, from }) => (
                  <CheckBox
                    name="s"
                    value={id}
                    checked={chosen.includes(id)}
                    disabled={isFull && !chosen.includes(id)}
                    onToggle={(checked) =>
                      onChange(checked ? [...chosen, id] : chosen.filter((other) => other !== id))
                    }
                    key={id}
                  >
                    <b>{name}</b>
                    <small>
                      {about}
                      {from && ' Calculated by this site.'}
                    </small>
                    <small>
                      {formatPeriodSpan(first, last, 'short')}, {unit}
                    </small>
                  </CheckBox>
                ))}
            </CheckBoxes>
          ))}
        </div>
        <div class="explore-panel-end">
          <p role="status">
            {!canCount
              ? `Up to ${mostMeasures} fit into one chart.`
              : isFull
                ? `${mostMeasures} are chosen, and more do not fit into one chart. Take one out to choose another.`
                : `${chosen.length} of ${mostMeasures} chosen.`}
          </p>
          <Button
            main
            type="submit"
            onClick={() => {
              // A browser also presses it when Enter is pressed in another field of the form.
              if (!root.current?.open) return;
              close();
              onDone();
            }}
          >
            Show the figures
          </Button>
        </div>
      </div>
    </details>
  );
}
