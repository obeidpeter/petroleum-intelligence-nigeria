// The kinds of question about bodies: who is responsible for something, whether one is, what one
// does, how two differ, and how to register with one.
import type { Body, Context, Draft, DraftBlock, Operation } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { answerFrom } from '../../respond/quote.ts';
import { listOf, upperFirst } from '../../respond/words.ts';
import {
  asking,
  comparing,
  describing,
  fitting,
  oneOf,
  type Said,
  type Words,
} from '../subject-words.ts';
import { confidence } from '../confidence.ts';
import { general, licences, trade, type Duty } from './duties.ts';
import { bodiesIn, roles, sentenceAbout, shortName } from './roles.ts';
import { statements, type Statement } from './statements.ts';

export interface Asked {
  context: Context;
  /** The question in plain words, with the id of a body for its name. */
  said: Said;
  /** The bodies and the activities named, each once, in order. */
  bodies: readonly Body[];
  duties: readonly Duty[];
  /** The states and towns named, as they were written. */
  homes: readonly string[];
  isDenied: boolean;
}

export interface Reply extends Pick<Statement, 'title' | 'reading' | 'from' | 'intent'> {
  score?: number;
  /** The words that the reply understands, besides the names. */
  knows: readonly Words[];
  operation?: Operation;
  after?: readonly DraftBlock[];
}

/** The bodies in the first line and in the reading are what the answer is about. */
export function draftOf(reply: Reply, context: Context): Draft | null {
  const { title, reading, from, intent = 'regulator', operation = 'describe', after = [] } = reply;
  const about = bodiesIn(`${title} ${reading}`);
  return answerFrom(
    from,
    {
      title,
      reading,
      query: { intent, operation, entities: about.map((id) => `body/${id}`) },
      after,
      links: about.flatMap((id) => linkToRecord('body', id, context) ?? []),
    },
    context,
  );
}

type Reader = (asked: Asked) => Reply | undefined;

const licence = oneOf('licence license permit');
/** Every reply about duties knows these. */
const bodyWords = oneOf(
  'body agency office authority institution regulator commission ministry department board government federal',
);
const regulating = oneOf(
  'regulate regulation regulatory oversee oversight control supervise monitor handle cover responsible responsibility charge look after deal enforce check test',
);
const licensing = oneOf(
  'licence license permit permission approval approve accredit certify certificate issue give grant award authorise sign out',
);
const requesting = oneOf('go see meet ask apply');
const starting = oneOf(
  'application contact request obtain open start set up establish build own operate new',
);

const termOf = ({ term }: Body): string => (term ? `term/${term}` : '');

/** The answer to who is responsible, and to whether `body` is. */
function aboutDuties({ said, duties, homes, isDenied }: Asked, body?: Body): Reply {
  const about = duties.length ? duties : [said.has(licence) ? licences : general];
  const title = about.map((duty) => duty.title).join('. ');
  const owners = bodiesIn(title);
  const isOwner = !body || owners.includes(body.id);
  // NUPRC only recommends what the Minister grants.
  const isShared = owners.length > 1 && body?.id !== 'mpr';
  const verdict = !isOwner ? 'No. ' : isShared ? 'In part. ' : 'Yes. ';
  const place = homes.length ? ` in ${listOf(homes)}` : '';
  return {
    knows: [
      bodyWords,
      regulating,
      licensing,
      requesting,
      starting,
      oneOf(trade, ...about.map(({ knows = '' }) => knows)),
    ],
    title: (body && !isDenied ? verdict : '') + title,
    reading: `${body ? `Whether ${shortName(body)}` : 'Which body'} is responsible${place}.`,
    from: about.map(({ from }) => from).join(' ') + (isOwner ? '' : ` ${termOf(body)}`),
    after: place
      ? [
          {
            type: 'text',
            label: upperFirst(place.trim()),
            text: 'The body is the same in every state. Planning, fire and other local rules differ and are not covered here.',
          },
        ]
      : [],
  };
}

/** Somebody who wants the licence is not the one who gives it: "who can get a depot licence". */
const applicant =
  /\bwho (?:(?:can|may|could|should|must|will|is|are|allowed|to|needs?) )*(?:get|apply|need|have|has|hold|own|open|start|build|operate|sell|buy|use|pay)s?\b(?!.*\b(?:to|with)(?: whom?)?$)/;

const responsible: Reader = (asked) => {
  const { said, duties, bodies } = asked;
  const { text } = said;
  const isPlace = /\bwhere\b.*\b(go|apply|submit|get|obtain)\b/.test(text) && said.has(licensing);
  const isWho = /\bwhom?\b/.test(text) || (said.has(bodyWords) && said.has(asking));
  // "Who are the filling stations in Lagos" asks for names. "Who collects royalties" does not.
  const own = oneOf(...duties.map(({ knows = '' }) => knows));
  if (!(isWho || isPlace) || !said.has(regulating, licensing, bodyWords, requesting, own))
    return undefined;
  // "Which licence" is about the licence and not about the body.
  if (applicant.test(text) || /\b(which|what) (licen[cs]e|permit|approval)s?\b/.test(text))
    return undefined;
  // "Is it NUPRC or NMDPRA?" may stand behind the question. Any other body is another subject.
  if (bodies.length && !/\bor\b/.test(text)) return undefined;
  const reply = aboutDuties(asked);
  return { ...reply, knows: [asking, describing, comparing, ...reply.knows] };
};

/** "Does NNPC regulate filling stations?" */
const yesOrNo: Reader = (asked) => {
  const { said, duties, bodies } = asked;
  const { text } = said;
  const [body, second] = bodies;
  if (!body || second || said.has(asking) || /\bonly\b|\b(i|we)\b.*\bneed/.test(text))
    return undefined;
  if (!/^(is|are|do|does|did|can|could|will|would|na)\b|^\w+ (na|is)\b/.test(text))
    return undefined;
  // "Is NNPC a regulator?" asks what it is, see describe().
  const isAbout = said.has(regulating, licensing) && !/\bregulators?\b/.test(text);
  if (!duties.length && !isAbout) return undefined;
  const reply = aboutDuties(asked, body);
  return { ...reply, knows: [...reply.knows, oneOf('pay')] };
};

const describe: Reader = ({
  said: { text },
  bodies: [body, second],
  duties,
  isDenied,
  context,
}) => {
  const role = body && roles[body.id];
  // "What does FRSC do for tankers?"
  const isElsewhere = duties.some(({ title }) => !bodiesIn(title).includes(body?.id ?? ''));
  const isRegulator = /^(is|na|\w+ na)\b.*\bregulator$/.test(text);
  // "Who regulates NNPC?" asks for another body, and "are there jobs at NUPRC" for something else.
  const isOther = /^(is|are|do|does|can|how)\b|\bwho (?!is \w+$)|\b(which|what) (body|agency)\b/;
  if (!role || second || isElsewhere || (isOther.test(text) && !isRegulator)) return undefined;
  // The office is a body, and the name of the person who holds it is not known here.
  if (body.id === 'mpr' && /\bwho\b/.test(text)) return undefined;
  const isDuty =
    /\b(do|does|roles?|functions?|duty|duties|mandate|responsib\w+|powers?|work|jobs?|purpose|in charge)\b/;
  const isName = /\b(stands? for|full name|meaning)\b/.test(text);
  const [does, reasons] = role.not ?? [];
  if (isDenied && !reasons) return undefined;
  const name = shortName(body);
  const verdict = /^(nuprc|nmdpra)$/.test(body.id) ? 'Yes. ' : 'No. ';
  const own = `${termOf(body)} ${isRegulator ? 'pia-overview/2' : (role.from ?? '')}`;
  const [title, verb, from = own] = isDenied
    ? [`${upperFirst(name)} does not ${does}`, 'does not do', reasons]
    : isName
      ? [
          `${name} stands for ${role.stands ?? body.name.replace(' (former)', '')}`,
          'stands for',
          termOf(body) || own,
        ]
      : [
          (isRegulator ? verdict : '') + sentenceAbout(body, context, text),
          isRegulator ? 'is' : 'does',
        ];
  return {
    // What a name means is a matter for the glossary, and the guide has more on the Minister.
    score:
      isDenied || isRegulator || (isDuty.test(text) && !isName && body.id !== 'mpr')
        ? confidence.certain
        : confidence.likely,
    knows: [asking, describing, oneOf(isDenied ? 'not no' : '')],
    title,
    reading: `What ${name} ${verb}.`,
    from,
  };
};

const compare: Reader = ({ said, bodies, duties, context }) => {
  if (bodies.length !== 2 || duties.length || !said.has(comparing, oneOf('what'))) return undefined;
  const isSame = /^(is|are)\b.*\bsame\b/.test(said.text);
  return {
    knows: [asking, comparing, describing],
    title: (isSame ? 'No. ' : '') + bodies.map((body) => sentenceAbout(body, context)).join('. '),
    reading: `How ${listOf(bodies.map(shortName))} differ.`,
    operation: 'compare',
    from: bodies.map((body) => termOf(body) || roles[body.id]?.from).join(' '),
  };
};

const registering = oneOf(
  'private company business register registration apply application step process requirement first before service level start any must online type obtain renew sell cooking lpg petrol fuel customer people keep record',
);

const register: Reader = ({ said, bodies, duties, isDenied, context }) => {
  const { text } = said;
  const asksHow =
    /\b(regist\w+|appl(y|ying|ication)|levels?)\b/.test(text) ||
    (said.has(licence) && /\b(how|where|need|want|which|what)\b|^can (i|we|a)\b/.test(text));
  const isOther =
    /\bhow (long|much)\b|\bwhen\b|\bfees?\b|\bcosts?\b|^who (?!must|should|has|have|needs?)\b|\bwh\w+ (body|agency)\b/;
  if (!asksHow || isDenied || isOther.test(text)) return undefined;
  // "How to register a company" and "NOGIC JQS registration" name the register and not the body.
  const isKept = ({ title }: Duty) => /NOGIC JQS|registers companies/.test(title);
  const [body, second] = bodies.length
    ? bodies
    : duties
        .filter(isKept)
        .flatMap(({ title }) => context.lexicon.bodies.get(bodiesIn(title)[0] ?? '') ?? []);
  const own = body && roles[body.id]?.register;
  const isLevel = body?.id === 'ndpc';
  if (!own || second || !(isLevel || duties.every(isKept))) return undefined;
  const [title, from] = own;
  // "We have 300 customers." The reader finds the level in the list.
  const counts = isLevel ? (text.match(/\b\d\S*/g) ?? []) : [];
  return {
    knows: [asking, registering, licensing, bodyWords, oneOf(trade, ...counts)],
    title,
    reading: `How to register with ${shortName(body)} or get its permit.`,
    from,
  };
};

const readers: readonly Reader[] = [yesOrNo, compare, register, responsible, describe];

export const repliesTo = (asked: Asked): Reply[] => [
  ...fitting(statements, asked.said).map(({ entry, knows }) => ({
    ...entry,
    knows: [asking, bodyWords, knows],
  })),
  // "Does NCDMB charge for it" asks for a fee.
  ...(/(?<!\bin )\bcharg(e|es|ing)\b/.test(asked.said.text) ? [] : readers).flatMap(
    (read) => read(asked) ?? [],
  ),
];
