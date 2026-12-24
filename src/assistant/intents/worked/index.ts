// Fees that the site has a rate for, worked out for the size or the sum in the question: see rates.ts.
import { byId } from '../../../shared/by-id.ts';
import { formatMoney } from '../../../shared/format.ts';
import type { Context, TaggedQuestion } from '../../contract.ts';
import { prose } from '../../respond/blocks.ts';
import { linkToRecord } from '../../respond/links.ts';
import { recordHeadline } from '../../respond/words.ts';
import { indexesOf } from '../../taggers/span.ts';
import { asksForAmount, has, quantitiesIn, wordsLike } from '../business.ts';
import { certain } from '../confidence.ts';
import { leftOver } from '../left-over.ts';
import { contentQuery, replyingWith, type Reply } from '../reply.ts';
import { rates, type Rate, type Size, type Worked } from './rates.ts';

export default replyingWith(61, (q, ctx) => {
  for (const rate of rates) {
    if (!rate.ask.every((pattern) => has(q, pattern)) || (rate.not && has(q, rate.not))) continue;
    const reply = replyFrom(rate, q, ctx);
    if (reply) return reply;
  }
  return undefined;
});

/** The words of a request for a fee, and of the visitor's own case. */
const asking =
  'how (much|large|big|high)|what|which|registration|costs?|fees?|pay(ing)?|price|amount|charges?|will|total|altogether|in all|licen[cs]es?|permits?|operating|operate|keep|hold|store|process|storage|capacity|tanks?|if|offer(ed|ing)?|(am |are |is )?(buying|selling|sells?|sold|bought|worth)|someone|application|compan(y|ies)|business|with|deal|share|over|for|a year';

/** The size that the rate needs. Another number would be left out of the reply, so it stops it. */
function sizeIn(q: TaggedQuestion, { size }: Rate): (Size & { tokens: number[] }) | undefined {
  const all = quantitiesIn(q).filter(({ value }) => value > 0);
  const unitOf = ({ unit, tokens }: (typeof all)[number]) =>
    unit || (q.tokens[Math.max(...tokens) + 1]?.text ?? '');
  const fits = new RegExp(`^(${size})$`);
  const [found, another] = all.filter((it) => fits.test(unitOf(it)));
  if (!found || another) return undefined;
  const years = all.find((it) => /^years?$/.test(unitOf(it)));
  const ends = [found, ...(years ? [years] : [])].flatMap(({ unit, tokens }) =>
    unit ? tokens : [...tokens, Math.max(...tokens) + 1],
  );
  return { value: found.value, unit: unitOf(found), years: years?.value, tokens: ends };
}

function replyFrom(rate: Rate, q: TaggedQuestion, ctx: Context): Reply | undefined {
  const size = sizeIn(q, rate);
  const worked = size && rate.work(size, ctx.data);
  if (!worked) return undefined;
  const own = [...rate.ask, asking].flatMap((pattern) => wordsLike(q, pattern));
  const left = leftOver(q, ctx, [...own, ...size.tokens], worked.notes);
  // "Renewing a 40,000 litre station licence" asks for its fee as well. Another question word does not.
  if (!left || (!asksForAmount({ q }) && has(q, 'when|where|who|why|how|can|may|must|do|does|is')))
    return undefined;
  return {
    score: certain,
    reason: 'a fee worked out for the size in the question',
    uses: q.spans.filter(({ type, optional }) => !optional && !/^(period|measure)$/.test(type)),
    words: indexesOf(q.tokens.filter((token) => !left.includes(token))),
    loose: true,
    draft: draftOf(worked, ctx),
  };
}

function draftOf(worked: Worked, ctx: Context): Reply['draft'] {
  const { label, amount, more = '', currency, text, notes, cites, at, table } = worked;
  const [kind, id = ''] = at.split('/');
  const isRoute = kind === 'route';
  const record = isRoute ? byId(ctx.data.routes, id)?.name : byId(ctx.data.guide, id)?.title;
  const say = amount === undefined ? 'no fee set' : formatMoney(amount, currency);
  const page = isRoute
    ? { label: `See the business route "${record}"`, to: `business/${id}` }
    : linkToRecord('guide', id, ctx);
  const fees = table && byId(ctx.data.fees, table);
  return {
    kind: 'answer',
    title: `${label}: ${say}${more}`,
    reading: `${recordHeadline(record ?? '', isRoute ? 'business route' : 'guide', 'official fees')}.`,
    query: {
      ...contentQuery([at]),
      intent: isRoute ? 'route' : 'content',
    },
    blocks: [
      amount === undefined
        ? prose('What the notice says', `${text}.`)
        : {
            type: 'calc',
            label,
            text: `${text} is ${say}.`,
            value: amount,
            unit: currency === 'NGN' ? 'naira' : 'US$',
            digits: 0,
          },
      prose('What to know', notes),
    ],
    cites,
    links: [
      ...(page ? [page] : []),
      ...(fees ? [{ label: `See the fee table "${fees.title}"`, to: `fees/${fees.id}` }] : []),
    ],
  };
}
