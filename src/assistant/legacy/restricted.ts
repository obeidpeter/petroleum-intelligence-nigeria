import { line, response, type LegacyIntent } from './question.ts';

export const restricted: LegacyIntent = ({ q, reviewerRecord }) => {
  if (!/restrict|internal|reviewer.only|secure|fixture|private|confidential|unpublished/.test(q))
    return;
  if (reviewerRecord === undefined)
    return response('Reviewer permission required', [
      line('Access', 'The public-data role cannot read, query or export restricted records.'),
    ]);
  if (/fixture|synthetic|test record/.test(q))
    return response('Synthetic reviewer test', [line('Synthetic test', reviewerRecord)]);
  return response('No internal dataset is attached', [
    line(
      'Coverage',
      'The reviewer role contains a synthetic test record only. Internal ministry datasets require approval.',
    ),
  ]);
};
