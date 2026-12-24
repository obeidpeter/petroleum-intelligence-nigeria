// What the page says about the filters: its title, its count, and what is chosen in words.
import { formatList } from '../../../shared/format.ts';
import { labelInText, upperFirst } from '../../../shared/words.ts';
import { statusNames, type AssetStatus } from '../../components/layer-shape/shapes.ts';
import { quote } from '../../lib/query.ts';
import { toTitle } from '../../lib/text.ts';

/** "162 facilities", or "12 of 162 facilities" when the filters leave some out. */
export const countWords = (found: number, total = found): string =>
  `${found === total ? '' : `${found} of `}${total} ${total === 1 ? 'facility' : 'facilities'}`;

export interface Subject {
  /** The labels of the layers. None of them for all. */
  layers: readonly string[];
  /** The name of a state. */
  state?: string | undefined;
  status?: AssetStatus | '' | undefined;
  q: string;
}

/** "Refineries and pipelines". A comma parts two labels when one has its own "and". */
function joinLabels(labels: readonly string[]): string {
  const inText = labels.map(labelInText);
  return upperFirst(
    inText.some((label) => label.includes(' and ')) ? inText.join(', and ') : formatList(inText),
  );
}

/** "Refineries in Rivers, not running", "Facilities with “gas” in Delta": what the filters ask for. */
export const describeSubject = ({ layers, state, status, q }: Subject): string =>
  [
    layers.length && layers.length < 3 ? joinLabels(layers) : 'Facilities',
    q && `with ${quote(q)}`,
    state && `in ${state}`,
  ]
    .filter(Boolean)
    .join(' ') + (status ? `, ${labelInText(statusNames[status])}` : '');

/** The title for an address. The page changes it with the address while it is open. */
export const titleOf = (subject: Subject, facility?: string): string =>
  facility
    ? toTitle(facility, ' on the map of Nigeria', ' on the map')
    : subject.q || subject.state || subject.status || subject.layers.length
      ? toTitle(describeSubject(subject), ' on the map of Nigeria', ' on the map')
      : 'Map of petroleum facilities in Nigeria';
