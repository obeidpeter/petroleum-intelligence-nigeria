// Change, comparison and trend of one measure: "did oil rise in June", "compare 2025 and 2026",
// "biggest drop this year", and every wish for a chart. The direction in a question is only what the
// visitor thinks. The reply says what the figures did, and never why.
import type { Context, Draft, IntentModule, SeriesView } from '../../contract.ts';
import { sumVolume, viewIn } from '../../engine/index.ts';
import { textBlock } from '../../respond/blocks.ts';
import { nameInText } from '../../respond/words.ts';
import { fullUnit, whyNotConverted } from '../../../shared/conversion.ts';
import { confidence } from '../confidence.ts';
import { askWhat, askWhen } from './ask.ts';
import type { Plan, PlanOf, Request } from './plan.ts';
import { read } from './read.ts';
import { many, twoTimes } from './sides.ts';
import { byMonth, present, overSpan } from './trend.ts';
import { ownWords } from './words.ts';

type Shape = Exclude<Plan['shape'], 'ask'>;
type Reply<Own extends Shape> = (
  view: SeriesView,
  plan: PlanOf<Own>,
  request: Request,
  context: Context,
) => Draft;
const changeWays: { [Own in Shape]: Reply<Own> } = {
  two: twoTimes,
  many,
  now: present,
  span: overSpan,
  steps: byMonth,
};

const changeIntent: IntentModule = {
  priority: 67,
  words: ownWords,

  score(question, context) {
    const request = read(question, context);
    if (!request) return null;
    const { plan, remark, uses, words } = request;
    const { weak, likely, certain } = confidence;
    return {
      score: plan.shape === 'ask' ? weak : remark ? likely : certain,
      reason: `one measure over time: ${plan.shape}`,
      uses,
      words,
    };
  },

  run(question, context) {
    const request = read(question, context);
    if (!request) return null;
    const { plan, view, unit = '', chart, total } = request;
    if (!view) return plan.shape === 'ask' ? askWhat(plan, request, context) : null;
    if (plan.shape === 'ask') return askWhen(view, plan.months[0]);
    const { measure } = view;
    const shown = unit ? viewIn(view, unit) : view;
    const draft = (changeWays[plan.shape] as Reply<Shape>)(shown ?? view, plan, request, context);
    if (!shown)
      return instead(
        draft,
        `no figure in ${fullUnit(measure.unit, unit)}`,
        whyNotConverted(measure.unit, unit, 30) ?? '',
      );
    const { refusal } = sumVolume(view, view.months);
    if (total && refusal && 'groups' in plan && plan.groups.some(({ months }) => months[1]))
      return instead(draft, 'no total', refusal);
    if (!chart || draft.kind !== 'answer') return draft;
    // The assistant draws nothing. The page of the measure does.
    const where = `The assistant answers in words and figures. For a chart, follow the link to ${nameInText(measure)} by month.`;
    return { ...draft, blocks: [...(draft.blocks ?? []), textBlock('Chart', where)] };

    /** What was asked for does not exist. The closest answer comes under its own name. */
    function instead(closest: Draft, what: string, why: string): Draft {
      const blocks = [textBlock('Why', why), textBlock('What there is', `${closest.title}.`)];
      return { ...closest, kind: 'not_covered', title: `${measure.name}: ${what}`, blocks };
    }
  },
};
export default changeIntent;
