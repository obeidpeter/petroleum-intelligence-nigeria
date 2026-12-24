import { absencesOf, describeAbsence } from '../../../shared/coverage.ts';
import type { Query } from '../../../shared/links.ts';
import { formatPeriodSpan, periodRange } from '../../../shared/periods.ts';
import type { ShownMeasure } from '../../../shared/shown.ts';
import { ButtonRow, LinkButton } from '../../components/button/button.tsx';
import { Empty } from '../../components/message/message.tsx';
import type { Choice } from './choices.ts';
import type { ExplorerValues } from './parameters.ts';
import { titleOf, wholeRange, type Range } from './view.ts';

type QueryWith = (part: Partial<ExplorerValues>) => Query;

/** Measures that belong together and answer a common question. */
const suggestions = [
  ['combined', 'crude'],
  ['gas', 'gas-flared'],
  ['petrol-supply', 'petrol-consumption'],
];

export function NothingChosen({
  choices,
  queryWith,
}: {
  choices: readonly Choice[];
  queryWith: QueryWith;
}) {
  const known = new Map(choices.map((choice) => [choice.id, choice]));
  return (
    <Empty
      title="Choose up to four measures to compare them on one calendar"
      action={
        <ButtonRow>
          {suggestions.map((ids) => {
            const own = ids.flatMap((id) => known.get(id) ?? []);
            return (
              own.length > 0 && (
                <LinkButton
                  to="explore"
                  query={queryWith({ s: own.map(({ id }) => id), from: '', to: '' })}
                  key={ids.join()}
                >
                  {titleOf(own)}
                </LinkButton>
              )
            );
          })}
        </ButtonRow>
      }
    >
      <p>Or begin with one of these:</p>
    </Empty>
  );
}

interface NoFiguresProps {
  measures: readonly ShownMeasure[];
  range: Range;
  today: string;
  queryWith: QueryWith;
}

/** None of the measures has a figure for the months that the reader asked for. */
export const NoFigures = ({ measures, range, today, queryWith }: NoFiguresProps) => (
  <Empty
    title={`No figures for ${formatPeriodSpan(range.from, range.to)}`}
    action={
      <LinkButton to="explore" query={queryWith({ ...wholeRange(range), month: '' })}>
        Show {formatPeriodSpan(range.first, range.last)}
      </LinkButton>
    }
  >
    {measures.map(({ id, name, months }) => (
      <p key={id}>
        <b>{name}.</b>{' '}
        {absencesOf(months, today, periodRange(range.from, range.to))
          .map(describeAbsence)
          .join(' ')}
      </p>
    ))}
  </Empty>
);
