import { lineClass, type LineNumber } from './lines.ts';

/** A piece of the line of a measure, to stand before its name. */
export const LineKey = ({ line }: { line: LineNumber }) => (
  <svg class={`line-key ${lineClass(line)}`} viewBox="0 0 18 10" aria-hidden="true">
    <path d="M0 5H18" stroke="currentColor" stroke-width="3" />
  </svg>
);

/** What the forms of a line mean, in every chart and trend. */
export const LineLegend = () => (
  <ul class="line-key-legend" role="list">
    <li>
      <svg width="34" height="10" aria-hidden="true">
        <path d="M0 5H22" stroke="currentColor" stroke-width="2" />
        <circle cx="28" cy="5" r="4" fill="currentColor" />
      </svg>
      reported
    </li>
    <li>
      <svg width="34" height="10" aria-hidden="true">
        <path d="M0 3H22M0 7H22" stroke="currentColor" stroke-width="1.2" />
        <circle cx="28" cy="5" r="3.2" fill="none" stroke="currentColor" stroke-width="2" />
      </svg>
      provisional, can still change
    </li>
    <li>
      <svg width="24" height="10" aria-hidden="true">
        <path d="M0 5H22" stroke="currentColor" stroke-width="1.5" stroke-dasharray="1.5 3.5" />
      </svg>
      not published yet
    </li>
  </ul>
);
