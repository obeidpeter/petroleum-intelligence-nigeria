import { line, response, type LegacyIntent } from './question.ts';

export const notCovered: LegacyIntent = ({ q }) => {
  if (
    !/forecast|predict|tomorrow|next year|profit|price|revenue|imports?|exports?|refining capacity|total demand|utilization|utilisation|gas supply gap/.test(
      q,
    )
  )
    return;
  return response('The evidence does not answer that question', [
    line(
      'Coverage',
      'This release covers reported national oil and gas production and domestic gas sales. A separate verified dataset would be needed for that measure or forecast.',
    ),
  ]);
};
