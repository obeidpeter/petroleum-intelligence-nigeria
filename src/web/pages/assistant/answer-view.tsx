import type { Answer, Dataset } from '../../../shared/types.ts';
import { SeriesChart } from '../../components/chart/series-chart.tsx';
import { DocumentList } from '../../components/document-list/document-list.tsx';
import { ExternalLink } from '../../components/external-link/external-link.tsx';
import { download } from '../../lib/download.ts';
import { latestFigures, metricById } from '../../lib/records.ts';
import { comparison } from '../overview/comparison.ts';
import { answerText } from './briefing.ts';

export function AnswerView({ dataset, answer }: { dataset: Dataset; answer: Answer }) {
  const metric = answer.metric ? metricById(dataset, answer.metric) : undefined;
  const [start, end] = answer.periods ?? [];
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
          <p>{line.text}</p>
        </div>
      ))}
      {answer.chart && metric && <SeriesChart metric={metric} start={start} end={end} />}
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
