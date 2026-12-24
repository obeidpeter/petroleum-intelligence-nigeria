import type { Still } from './still.ts';
import { missingNames } from './words.ts';

type Screen = 'map-view-small' | 'map-view-wide' | undefined;

/** Stands under a picture: how exact the marks are, which states have no name, and the credit. */
export const StillNotes = ({ still: { precision, small, wide, credit } }: { still: Still }) => {
  const sentence = (names: readonly string[], screen?: Screen) =>
    names.length > 0 && <p class={screen}>{missingNames(names)}</p>;
  return (
    <div class="map-view-notes">
      {precision && <p>{precision}</p>}
      {sentence(small.missing, wide && 'map-view-small')}
      {wide && sentence(wide.missing, 'map-view-wide')}
      <p>{credit}</p>
    </div>
  );
};

interface LiveProps {
  still: Still;
  /** The states without a name now. Undefined until the map has loaded. */
  missing: readonly string[] | undefined;
  /** False when the page gives the credit in its own text. */
  withCredit: boolean;
}

/**
 * The same under a map that moves. The names open over the map, because a sentence that grows and
 * shrinks would change the size of the map with every step.
 */
export const LiveNotes = ({ still, missing, withCredit }: LiveProps) => (
  <div class="map-view-notes map-view-foot">
    <div class="map-view-credit">
      {still.precision && <p>{still.precision}</p>}
      {withCredit && <p>{still.credit}</p>}
    </div>
    {missing ? (
      <NamesLeft names={missing} />
    ) : !still.wide ? (
      <NamesLeft names={still.small.missing} />
    ) : (
      <>
        <NamesLeft names={still.small.missing} screen="map-view-small" />
        <NamesLeft names={still.wide.missing} screen="map-view-wide" />
      </>
    )}
  </div>
);

interface NamesLeftProps {
  names: readonly string[];
  screen?: Screen;
}

const NamesLeft = ({ names, screen }: NamesLeftProps) =>
  names.length > 0 && (
    <div class={screen}>
      <details>
        <summary>
          {names.length === 1 ? '1 state without a name' : `${names.length} states without a name`}
        </summary>
        <p>{missingNames(names)}</p>
      </details>
    </div>
  );
