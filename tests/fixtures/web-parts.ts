// The pages as the worker bundles them, with a way to draw one island by itself. Node cannot read
// JSX, so the tests load this file with importModule().
import { h, type ComponentProps, type ComponentType } from 'preact';
import { renderToString } from 'preact-render-to-string';
import islands from '../../src/web/islands.gen.ts';
import { Header } from '../../src/web/shell/header.tsx';

export * from '../../src/web/render.tsx';

/** What the browser draws first for an island with these props. */
export function drawIsland(name: string, props: object): string {
  const part = (islands as unknown as Record<string, ComponentType<object> | undefined>)[name];
  if (!part) throw new RangeError(`There is no island ${name}`);
  return renderToString(h(part, props));
}

/** The top of a page with any navigation, also with pages that nobody has built yet. */
export const drawHeader = (props: ComponentProps<typeof Header>): string =>
  renderToString(h(Header, props));
