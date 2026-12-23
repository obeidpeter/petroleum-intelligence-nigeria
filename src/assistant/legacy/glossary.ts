import { cite, line, response, type LegacyIntent } from './question.ts';

export const glossary: LegacyIntent = ({ data, q }) => {
  if (
    !/condensate|mmscf|bscf|flaring|midstream|upstream|downstream|what (?:does|is) (?:lpg|lng)/.test(
      q,
    ) ||
    !/mean|defin|what is|what are|what does|explain/.test(q) ||
    /latest|compare|change|trend|total|production in/.test(q)
  )
    return;
  const entry = data.glossary.find((item) => item.keywords.some((term) => q.includes(term)));
  if (!entry) return;
  return response(
    entry.term,
    [line('Definition', entry.definition)],
    entry.sources.map((id) => cite(data, id, 'Reference')),
  );
};
