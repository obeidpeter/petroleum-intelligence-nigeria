// The place and the scale of a map as a parameter of the address.
import type { Parameter } from '../../lib/query.ts';
import { readPlace } from './view.ts';

/** For the text that a map gives to onMove(). Empty while the map shows what it shows at first. */
export const mapPlace: Parameter<string> = {
  usual: '',
  read([word = '']) {
    if (readPlace(word)) return { value: word };
    return {
      value: '',
      notice: 'The link asks for a place that is not on this map. The map shows its first view.',
    };
  },
  write: (value) => value,
};
