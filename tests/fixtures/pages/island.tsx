import type { ComponentType } from 'preact';
import { Island as TypedIsland } from '../../../src/web/components/island/island.tsx';

/** The generated list, and so the type of an island, has only the ones of the real pages. */
export const Island = TypedIsland as unknown as ComponentType<{
  of: string;
  props: object;
  when: 'now' | 'visible';
}>;
