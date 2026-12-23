// The pages as the worker bundles them, with a way to draw one island by itself. Node cannot read
// JSX, so the tests load this file with importModule().
import { h, type ComponentType } from 'preact';
import { renderToString } from 'preact-render-to-string';
import islands from '../../src/web/islands.gen.ts';

export * from '../../src/web/render.tsx';

/** What the browser draws first for an island with these props. */
export function drawIsland(name: string, props: object): string {
  const part = (islands as Record<string, ComponentType<object> | undefined>)[name];
  if (!part) throw new RangeError(`There is no island ${name}`);
  return renderToString(h(part, props));
}
