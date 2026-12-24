// How texts name the states and the kinds of facilities. "Delta" is also a part of a river, "Niger"
// a river and a country, and "Lagos" a city, so a sentence and a title say "Delta State".
import type { Entity } from '../../shared/types.ts';
import { labelInText } from '../../shared/words.ts';

type Named = Pick<Entity.State, 'id' | 'name'>;

/** "Rivers State", or "Federal Capital Territory", which is no state. */
export const stateTitle = ({ id, name }: Named): string => (id === 'fct' ? name : `${name} State`);

/** The same inside a sentence: "the Federal Capital Territory". */
export const stateInText = (state: Named): string =>
  state.id === 'fct' ? `the ${state.name}` : stateTitle(state);

type Layer = Pick<Entity.Layer, 'label' | 'singular'>;

/** "oil and gas fields", or "LNG plant" for one of them. */
export const kindInText = ({ label, singular }: Layer, count = 2): string =>
  labelInText(count === 1 ? singular : label).replace(' & ', ' and ');
