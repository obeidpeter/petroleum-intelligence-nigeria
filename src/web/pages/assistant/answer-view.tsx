import type { Answer, Dataset } from '../../../shared/types.ts';
import { SeriesChart } from '../../components/chart/series-chart.tsx';
import { DocumentList } from '../../components/document-list/document-list.tsx';
import { ExternalLink } from '../../components/external-link/external-link.tsx';
import { comparison } from '../../lib/comparison.ts';
import { download } from '../../lib/download.ts';
import { latestFigures, metricById } from '../../lib/records.ts';
import { answerText } from './briefing.ts';

export function AnswerView({
  dataset,
  answer,
  onChoose,
}: {
  dataset: Dataset;
  answer: Answer;
  onChoose?: (question: string) => void;
}) {
  const metric = answer.metric ? metricById(dataset, answer.metric) : undefined;
  const start = answer.periods?.[0];
  const end = answer.periods?.at(-1);
  const openChart = () => {
    if (!answer.metric || !metric) return;
    const { previous, latest } = latestFigures(metric);
    comparison.current = {
      metric: answer.metric,
      geography: 'Nigeria',
      start: start || previous.period,
      end: end || start || latest.period,
      briefing: false,
    };
    location.hash = '#overview';
  };
  return (
    <>
      <h3>{answer.title}</h3>
      {answer.lines.map((line, index) => (
        <div key={index} class="answer-line">
          <strong>{line.type}</strong>
          {line.table ? (
            <div class="assistant-table" role="region" aria-label={line.type} tabIndex={0}>
              <table aria-label={line.type}>
                <thead>
                  <tr>
                    {line.table.columns.map((col, i) => (
                      <th key={i} scope="col">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {line.table.rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>{line.text}</p>
          )}
        </div>
      ))}
      {answer.options && onChoose && (
        <div class="assistant-samples">
          {answer.options.map((o) => (
            <button
              key={o.question}
              type="button"
              class="button"
              onClick={() => onChoose(o.question)}
            >
              {o.question}
            </button>
          ))}
        </div>
      )}
      {answer.chart && metric && (
        <>
          <p class="caption">
            Full published series · {metric.name} ({metric.unit})
          </p>
          <SeriesChart metric={metric} start={start} end={end} />
        </>
      )}
      {answer.sources.length > 0 && (
        <div>
          <strong>Evidence</strong>
          <DocumentList>
            {answer.sources.map((source, index) => (
              <li key={index}>
                <ExternalLink href={source.url}>{source.title}</ExternalLink> · {source.period}
              </li>
            ))}
          </DocumentList>
        </div>
      )}
      <div class="assistant-return actions">
        {metric && (
          <button class="button tonal" type="button" onClick={openChart}>
            Open matching chart
          </button>
        )}
        {answer.atlas && (
          <a href={`#atlas/${answer.atlas}`} class="button tonal">
            View in atlas
          </a>
        )}
        {answer.links
          ?.filter((link) => link.href !== '#atlas/' + answer.atlas)
          .map(({ label, href }) =>
            /^#[a-z0-9/-]+$/.test(href) ? (
              <a key={href} href={`#${href.slice(1)}`} class="button tonal">
                {label}
              </a>
            ) : (
              <ExternalLink key={href} href={href}>
                {label}
              </ExternalLink>
            ),
          )}
        {answer.title.startsWith('Briefing') && (
          <button
            type="button"
            class="button"
            onClick={() =>
              download(
                'petroleum-evidence-briefing.txt',
                answerText(answer),
                'text/plain;charset=utf-8',
              )
            }
          >
            Download briefing
          </button>
        )}
      </div>
    </>
  );
}
