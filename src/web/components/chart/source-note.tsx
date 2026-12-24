import { Sources, type CitedSource } from '../source/source.tsx';

interface Props {
  sources: readonly CitedSource[];
  /** How the site works the figures out, as sentences. */
  methods?: readonly string[];
}

/** Where the figures of a chart are from, in one line below it. Nothing without a source. */
export function SourceNote({ sources, methods = [] }: Props) {
  if (!sources.length) return null;
  return (
    <p class="chart-source note quiet">
      {sources.length > 1 ? 'Sources: ' : 'Source: '}
      <Sources sources={sources} />. {methods.join(' ')}
    </p>
  );
}
