import { line, response, type LegacyIntent } from './question.ts';

export const state: LegacyIntent = ({ data, q }) => {
  const named = data.stateNames.some((name) =>
    new RegExp('(?:^|[^a-z])' + name.toLowerCase() + '(?:[^a-z]|$)').test(q),
  );
  if (!named && !/state.level|by state|each state|per state|local government/.test(q)) return;
  return response(
    'State-level series unavailable',
    [
      line(
        'Coverage',
        'Comparable state-level production or domestic gas sales are not available in the pilot. The dashboard uses national data and the atlas shows selected assets.',
      ),
    ],
    [],
    { atlas: 'all' },
  );
};
