// The parts of one route: how to start, the permits in order, how long they last, and the steps.
import { byId } from '../../../shared/by-id.ts';
import { wordsOf } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';
import type { Draft, Operation } from '../../contract.ts';
import { listOf, lowerFirst, capital } from '../../respond/words.ts';
import { formatMoneyRange } from '../../../shared/format.ts';
import {
  allowances,
  conceptOf,
  conceptsIn,
  helpOf,
  listOn,
  inText,
  leans,
  ownAdvice,
  permitsFrom,
  replyAbout,
  sentencesIn,
  textCites,
  textOn,
  type Blocks,
  type Business,
  type Permit,
  type Permits,
  type Route,
} from '../business.ts';
import { linesOf, sayFee } from '../fee-lines.ts';

/** The permits of the business in the question: a CNG workshop and a station have their own. */
export function permitsOf({ permits }: Route, { q }: Business): Permits {
  const words = wordsOf(q);
  const other = /workshop|conver[ts]/.test(words)
    ? 'Station: '
    : /station|refuel/.test(words)
      ? 'Workshop: '
      : '-';
  return permits.filter(({ title }) => !title.startsWith(other));
}

const isConditional = ({ title }: Permit) => /\bonly (if|for)\b/.test(title);
/** The licences that allow the business itself, not the registrations around it. */
const isMain = (permit: Permit) =>
  !isConditional(permit) &&
  /licen[cs]e|service permit|accreditation as/i.test(permit.title) &&
  /^(NMDPRA|NUPRC|NADDC)/.test(permit.authority);

const bodiesOf = (permits: Permits) =>
  unique(permits.map(({ authority }) => authority.split(/,| and /)[0] ?? ''));
const withoutVariant = ({ title }: Permit) => capital(title.replace(/^\w+: /, ''));

/** "Licence to establish (LTE) and licence to operate (LTO), from NMDPRA". */
function bodyNames(permits: Permits): string {
  const [body, another] = bodiesOf(permits);
  return another
    ? listOf(permits.map((permit) => `${withoutVariant(permit)} from ${bodiesOf([permit])[0]}`))
    : `${capital(listOf(permits.map((permit) => inText(withoutVariant(permit)))))}, from ${body}`;
}

/** What the permits or the fees depend on. */
const dependsOn = (choices: Route['choices'] = []): Blocks =>
  choices.flatMap((choice) =>
    choice.id === 'later-steps' ? [] : textOn(choice.label, helpOf(choice).join(' ')),
  );

/** The licences with their conditions, and what the other permits are in short. */
function shortOf(permit: Permit): string {
  const isFull = isMain(permit) || isConditional(permit);
  const text = sentencesIn(permit.text)
    .filter((item) => !/^The fees? shown/.test(item))
    .slice(0, isFull ? 2 : 1)
    .join(' ');
  return isFull || text.length <= 160 ? text : '';
}

const inOrder = (permits: Permits, isShort = false): Blocks =>
  listOn(
    'Permits, in order',
    permits.map((permit, index) =>
      `${index + 1}. ${permit.title}, ${permit.authority}. ${isShort ? '' : shortOf(permit)}`.trim(),
    ),
  );

const citesOf = (permits: Permits) => permits.flatMap(({ cites }) => cites);

export function describe(route: Route, biz: Business): Draft {
  const permits = permitsOf(route, biz);
  const { name, startup, workingCapital, promise, choices, costNote, steps } = route;
  const [reason] = sentencesIn(costNote).filter((item) => /^No total/.test(item));
  return replyAbout(
    route,
    {
      title: `${name}: ${startup ? `${formatMoneyRange(startup.low, startup.high, 'NGN')} to start` : 'what it takes to start'}`,
      blocks: [
        ...textOn('The business', promise),
        ...(startup && workingCapital
          ? allowances([
              ['To start', startup],
              ['Working capital', workingCapital],
            ])
          : textOn(
              'What it costs',
              `${reason} The page of the route has the official fees and the costs to get a quote for.`,
            )),
        ...inOrder(permits, true),
        ...dependsOn(choices),
        ...steps.flatMap(({ id, title, text }) =>
          /^(validation|launch)$/.test(id) ? textOn(title, text) : [],
        ),
      ],
      cites: citesOf(permits),
    },
    biz,
  );
}

/** The permits of a route in their order, or those that the question names. */
export function permitsReply(route: Route, permits: Permits, biz: Business): Draft {
  const [only, another] = permits;
  const main = permits.filter(isMain);
  const cites = citesOf(permits);
  if (only && !another) {
    const { title, authority, text, validity } = only;
    const fees = linesOf(biz.ctx.data).flatMap(({ fee, permit, label, route: { id } }) =>
      fee && id === route.id && permit === only ? [`${capital(label)}: ${sayFee(fee)}.`] : [],
    );
    return replyAbout(
      route,
      {
        title: `${title}, from ${authority}`,
        part: 'permits',
        blocks: [
          ...textOn(title, text),
          ...textOn('How long it lasts', validity),
          ...textOn('Official fee', fees.length > 4 ? '' : fees.join(' ')),
        ],
        cites,
      },
      biz,
    );
  }
  // "Does a tanker need FRSC registration" is about two permits, and not about the whole order.
  const isPart = !main.length && permits.length <= 3;
  const overview = byId(route.steps, 'permits');
  return replyAbout(
    route,
    {
      operation: 'list',
      ...(main.length || isPart
        ? { title: `${route.name}: ${bodyNames(main.length ? main : permits)}` }
        : {}),
      part: 'permits',
      blocks: [
        ...inOrder(permits),
        ...(isPart ? [] : dependsOn(route.choices)),
        ...(isPart || !overview ? [] : textOn(overview.title, overview.text)),
      ],
      cites,
    },
    biz,
  );
}

/** "Which permits do I not need": the texts say what is needed, and what only on a condition. */
export function conditionalPermits(route: Route, permits: Permits, biz: Business): Draft {
  const only = permits.filter(isConditional);
  return replyAbout(
    route,
    {
      operation: 'list',
      title: `${route.name}: this site names no permit that is not needed`,
      part: 'permits that depend on the work',
      blocks: [
        ...listOn(
          'Only on a condition',
          only.map((permit) => `${permit.title}. ${shortOf(permit)}`),
        ),
        ...inOrder(permits, true),
      ],
      cites: citesOf(permits),
    },
    biz,
  );
}

/** Who gives the main licences of a route. */
export function giver(route: Route, permits: Permits, biz: Business): Draft | null {
  const main = permits.filter(isMain);
  const bodies = bodiesOf(main);
  // "Who approves truck calibration" is about the permit whose title says so.
  const words = biz.q.tokens.map(({ text }) => conceptOf(text));
  const fit = ({ title }: Permit) => {
    const own = conceptsIn(title);
    return words.filter((word) => own.has(word)).length;
  };
  const [best] = permits.toSorted((a, b) => fit(b) - fit(a));
  if (best && main.every((permit) => fit(permit) + 1 < fit(best)))
    return permitsReply(route, [best], biz);
  return main.length
    ? replyAbout(
        route,
        {
          title: `${listOf(bodies)}: ${listOf(main.map(({ title }) => title))}`,
          part: 'who gives the permits',
          blocks: [
            ...main.flatMap((permit) => textOn(permit.title, shortOf(permit))),
            ...listOn(
              'Other registrations and permits',
              permits
                .filter((permit) => !main.includes(permit))
                .map(({ title, authority }) => `${title}: ${authority}`),
            ),
          ],
          cites: citesOf(main),
          entities: bodies.map((name) => `body/${name.toLowerCase()}`),
        },
        biz,
      )
    : null;
}

/** Which category of a service permit fits: what each regulator lists where. */
export function categories(route: Route, biz: Business): Draft | null {
  const { authorities } = biz;
  const about = dependsOn(
    route.choices?.filter(
      ({ label }) => !authorities.length || authorities.some((name) => label.includes(name)),
    ),
  );
  const own = permitsFrom(route.permits, authorities).filter(({ title }) => /OGISP/.test(title));
  return about.length
    ? replyAbout(
        route,
        {
          title: `${route.name}: the category depends on the work and on the regulator`,
          part: 'category of the service permit',
          blocks: [
            ...about,
            ...own.flatMap(({ title, authority, text }) =>
              textOn(
                `${title}, ${authority}`,
                sentencesIn(text)
                  .filter((item) => /\b(Major|Specialised|General|category)\b/.test(item))
                  .join(' '),
              ),
            ),
          ],
          cites: citesOf(own),
        },
        biz,
      )
    : null;
}

/** What a text says about renewals, with what the sentence before it adds: the fee, the size. */
const renewalSentences = (text: string): string[] =>
  sentencesIn(text).flatMap((item, at, all) => {
    const before = all[at - 1] ?? '';
    if (leans.test(item) && /year/.test(item)) return `${before} ${item}`;
    if (/^On renewal/.test(item)) return `${before} ${item}`;
    const [size] = /^an outlet with [\d,]+ litres/i.exec(before) ?? [];
    return /\brenew(al|ed)\b|(each|every) year|yearly/i.test(item)
      ? item.replace('the same outlet', size?.toLowerCase() ?? '$&')
      : [];
  });

/**
 * How long permits last, and what the texts say about renewals. For the cost of a renewal: null
 * when no text has an amount, because the fee table only has that of a new licence.
 */
export function renewals(
  route: Route,
  permits: Permits,
  biz: Business,
  isCost = false,
): Draft | null {
  const lasting = permits.filter(({ validity }) => validity);
  // A question about one permit gets nothing about the fees of another.
  const isWhole = permits.length === route.permits.length;
  const notes = [
    ...permits.map(({ text }) => text),
    ...linesOf(biz.ctx.data).flatMap(({ route: own, cost, permit }) =>
      own === route && cost?.note && !cost.when && (permit ? permits.includes(permit) : isWhole)
        ? cost.note.replaceAll('This one', cost.label)
        : [],
    ),
    ...(isCost || !isWhole ? [] : [route.costNote]),
  ].flatMap(renewalSentences);
  // The licence that comes back is the last one, to operate.
  const last = lasting.filter(isMain).at(-1) ?? (lasting.length === 1 ? lasting[0] : undefined);
  const title = isCost
    ? notes.find((item) => /^Renewal costs/.test(item))
    : last &&
      `${withoutVariant(last)}: ${lowerFirst(sentencesIn(last.validity ?? '')[0] ?? '').replace(/, and ask.*/, '')}`;
  if (!lasting.length || (isCost && !title)) return null;
  const back = textOn('What comes back', unique(notes).slice(0, 5).join(' '));
  const long = listOn(
    'How long it lasts',
    lasting.map((permit) => `${permit.title}: ${permit.validity}`),
  );
  return replyAbout(
    route,
    {
      ...(title ? { title: title.replace(/\.$/, '') } : {}),
      part: isCost ? 'what a renewal costs' : 'how long each permit lasts',
      blocks: isCost ? [...back, ...long] : [...long, ...back],
      cites: citesOf(lasting),
    },
    biz,
  );
}

/** One or more steps of the route in full, or the reasons not to start. */
export function stepsReply(
  route: Route,
  ids: readonly string[],
  biz: Business,
  operation: Operation = 'describe',
): Draft | null {
  const { stopIf = [] } = route;
  const steps = ids.flatMap((id) => byId(route.steps, id) ?? []);
  const isRisks = ids.includes('risks') && stopIf.length > 0;
  if (!steps.length && !isRisks) return null;
  const text = isRisks ? stopIf.join(' ') : steps.map((step) => step.text).join(' ');
  return replyAbout(
    route,
    {
      operation: isRisks ? 'list' : operation,
      part: isRisks ? 'reasons not to start' : listOf(steps.map(({ title }) => inText(title))),
      blocks: [
        ...(isRisks
          ? listOn('Do not start if one of these is true', stopIf)
          : steps.flatMap((step) => textOn(step.title, step.text))),
        ...ownAdvice(route, text),
      ],
      cites: textCites(route, text),
    },
    biz,
  );
}
