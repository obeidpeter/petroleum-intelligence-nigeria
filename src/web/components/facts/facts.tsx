import type { ComponentChildren } from 'preact';

export interface Fact {
  term: string;
  value: ComponentChildren;
  /** True for a value that needs the whole width of the margin, such as a citation. */
  wide?: boolean;
}

interface Props {
  facts: readonly Fact[];
  /** Term and value side by side, for a record in the wide column. */
  across?: boolean;
}

/** Terms and their values: status, source, method and limits of what stands beside them. */
export const Facts = ({ facts, across }: Props) => (
  <dl class={across ? 'facts facts-across' : 'facts'}>
    {facts.map(({ term, value, wide }) => (
      <div class={wide ? 'facts-wide' : undefined} key={term}>
        <dt>{term}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

/** A value that no source gives. It differs from a figure that is not published yet. */
export const NotStated = ({ children = 'Not stated' }: { children?: ComponentChildren }) => (
  <span class="facts-not-stated">{children}</span>
);
