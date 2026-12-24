import { lineClass } from '../line-key/lines.ts';
import { noteOnStatus, showBars, type BarsData } from './bars.ts';

/**
 * Bars for parts of a total or for counts of years. It is a table with a bar beside each name, so it
 * needs no script and nothing beside it says the same again. The title is only for screen readers,
 * because the page has a heading. An open bar is provisional.
 */
export function Bars({ data }: { data: BarsData }) {
  const { title, of, unit, total } = data;
  return (
    <div class="chart-bars-room">
      <table class="chart-bars">
        <caption>
          <span class="sr">{title}. </span>
          {noteOnStatus(data)}
        </caption>
        <thead>
          <tr>
            <th scope="col">{of}</th>
            <th scope="col" class="num">
              {unit}
            </th>
            {total && (
              <th scope="col" class="num">
                Share
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {showBars(data).map(
            ({ name, words, value, figure, below, share, length, line, status, kind }) => (
              <tr class={kind === 'total' ? 'chart-total' : undefined} key={name}>
                <th scope="row">
                  <span class={kind === 'bar' ? 'chart-bar' : undefined}>
                    <span>
                      {name} {words && <small>{words}</small>}
                    </span>
                    {length > 0 && (
                      <svg class={lineClass(line ?? 1)} width="100%" height="13" aria-hidden="true">
                        {status === 'provisional' ? (
                          <rect
                            x="0.75"
                            y="0.75"
                            width={percent(length)}
                            height="11.5"
                            fill="var(--paper)"
                            stroke="currentColor"
                            stroke-width="1.5"
                          />
                        ) : (
                          <rect width={percent(length)} height="13" fill="currentColor" />
                        )}
                      </svg>
                    )}
                  </span>
                </th>
                <td class="num">
                  {value === null ? <small>{figure}</small> : figure}
                  {below && <small class="chart-bars-below">{below}</small>}
                </td>
                {total && <td class="num">{share}</td>}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Room for the edge of an open bar on the right. */
const percent = (length: number) => `${Math.round(length * 9900) / 100}%`;
