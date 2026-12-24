import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { formatPeriodSpan } from '../../../shared/periods.ts';
import { Button } from '../../components/button/button.tsx';
import { CheckBox, CheckBoxes, TextField } from '../../components/field/field.tsx';
import type { Choice } from './choices.ts';
import { mostMeasures } from './parameters.ts';
import { findChoices } from './view.ts';

interface Props {
  choices: readonly Choice[];
  chosen: readonly string[];
  onChange: (chosen: readonly string[]) => void;
  /** The reader has finished and wants to see the figures. */
  onDone: () => void;
}

/**
 * All measures by group. It opens and closes without a script. Then every measure has its meaning
 * beside it, and the button at the end sends the form. With one, a field finds a measure by a word,
 * and the meanings come when they are asked for, so that all measures fit into one look.
 */
export function Picker({ choices, chosen, onChange, onDone }: Props) {
  const root = useRef<HTMLDetailsElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  // Without a script nobody counts, and a box that cannot be ticked would keep a reader from
  // exchanging one of four.
  const [isLive, setIsLive] = useState(false);
  const [words, setWords] = useState('');
  const [explains, setExplains] = useState(false);
  useEffect(() => setIsLive(true), []);
  // The chip of a new measure may come after the measure itself, and it can move the list as well.
  const last = useRef('');
  useLayoutEffect(() => {
    if (!root.current?.open) return;
    const next = `${chosen.join()} ${root.current.offsetTop}`;
    if (next !== last.current) keepAbove(bar.current);
    last.current = next;
  });
  const close = () => {
    if (root.current) root.current.open = false;
  };
  const isFull = isLive && chosen.length >= mostMeasures;
  const found = findChoices(choices, words);
  const groups = [...new Set(choices.map(({ group }) => group))].filter((group) =>
    found.some((choice) => choice.group === group),
  );
  return (
    <details
      class="explore-picker"
      ref={root}
      onToggle={() => {
        if (!root.current?.open) setWords('');
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !root.current?.open) return;
        event.preventDefault();
        close();
        root.current.querySelector('summary')?.focus();
      }}
    >
      <summary class="button explore-picker-button">
        {chosen.length ? (
          <span>
            Change<span class="explore-picker-what"> measures</span>
            {` (${chosen.length} of ${mostMeasures})`}
          </span>
        ) : (
          'Choose measures'
        )}
      </summary>
      <div class="explore-panel">
        {isLive && (
          <div
            class="explore-find"
            onKeyDown={(event) => {
              // Enter would press the button at the end of the panel.
              if (event.key === 'Enter' && event.target instanceof HTMLInputElement)
                event.preventDefault();
            }}
          >
            <TextField
              id="explore-find"
              name="find"
              type="search"
              label="Find a measure"
              value={words}
              onType={setWords}
            />
            <Button pressed={explains} onClick={() => setExplains(!explains)}>
              Say what each one means
            </Button>
            <p role="status">
              {words.trim() &&
                (found.length
                  ? `${found.length} of ${choices.length} measures`
                  : 'No measure has these words. Try another one, such as gas or stock.')}
            </p>
          </div>
        )}
        <div class="explore-groups">
          {groups.map((group) => (
            <CheckBoxes label={group} key={group}>
              {found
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
                    {(!isLive || explains) && (
                      <small>
                        {about}
                        {from && ' Calculated by this site.'}
                      </small>
                    )}
                    <small>
                      {formatPeriodSpan(first, last, 'short')}, {unit}
                    </small>
                  </CheckBox>
                ))}
            </CheckBoxes>
          ))}
        </div>
        <div class="explore-panel-end" ref={bar}>
          <p role="status">
            {!isLive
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

/**
 * A measure that is chosen adds a chip above the list and a line to the bar at its end. Neither may
 * move the box that has the focus under the bar.
 */
function keepAbove(bar: HTMLElement | null) {
  const box = document.activeElement?.closest('.explore-groups label');
  if (!bar || !box) return;
  const hidden = box.getBoundingClientRect().bottom + 4 - bar.getBoundingClientRect().top;
  if (hidden > 0) scrollBy({ top: hidden, behavior: 'instant' });
}
