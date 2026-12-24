// Answers from the guides to the Petroleum Industry Act and to the licensing round: the sentence
// that answers, the rest of its paragraph, and the sections of the law behind it.
import type { Context, TaggedQuestion } from '../../contract.ts';
import { linkToRecord } from '../../respond/links.ts';
import { listOf, recordHeadline } from '../../respond/words.ts';
import { formatDate } from '../../../shared/format.ts';
import type { Passage } from '../passages.ts';
import type { Cite, Part, TextRecord } from '../texts.ts';
import { textBlock } from '../../respond/blocks.ts';
import { blocksOf, contentQuery, stepFor, takenIn, type Reply } from '../reply.ts';

export function guideReply(
  question: TaggedQuestion,
  passage: Passage,
  context: Context,
): Reply | undefined {
  const { record, part } = passage;
  const score = stepFor(passage, question);
  const taken = score && takenIn(question, passage, context);
  const link = linkToRecord('guide', record.id, context);
  if (!taken || !link) return undefined;
  const behind = part.role === 'summary' ? paragraphBehind(passage) : undefined;
  // "Do I need a licence": a list of cases says less than the summary of the section.
  const summary = record.parts.find(({ role }) => role === 'summary');
  const wantsYes = /^(do|does|is|are|must|should|can|may)$/.test(question.tokens[0]?.text ?? '');
  const draft = blocksOf(passage, 'Answer', behind ? 'In short' : 'More from this paragraph');
  // The guide was written before the days that it names.
  const passed = context.data.calendar.flatMap(({ kind, date = '', endDate = date }) =>
    kind === 'licensing' &&
    date &&
    endDate < context.now &&
    JSON.stringify(draft).includes(formatDate(endDate))
      ? formatDate(endDate)
      : [],
  );
  return {
    score,
    reason: `a section of a guide speaks of ${Math.round(passage.score * 100)}% of the question`,
    ...taken,
    loose: true,
    draft: {
      kind: 'answer',
      title: record.name,
      reading: `${recordHeadline(record.name, `a section of the guide to the ${guideName(record, context)}`)}.`,
      query: contentQuery([`guide/${record.id}`]),
      blocks: [
        ...draft,
        ...(passed.length
          ? [
              textBlock(
                'What has passed',
                `Today is ${formatDate(context.now)}, so ${listOf(passed)} ${passed.length > 1 ? 'have' : 'has'} passed.`,
              ),
            ]
          : []),
        ...(behind?.part ? [textBlock('In detail', behind.part.sentences.join(' '))] : []),
        ...(!behind && wantsYes && summary
          ? [textBlock('In short', summary.sentences.join(' '))]
          : []),
      ],
      cites: behind ? behind.cites : part.cites,
      links: [link],
    },
  };
}

const guideName = ({ guide }: TextRecord, { data }: Context): string =>
  guide === 'licensing-round'
    ? `${data.blocks[0]?.round ?? ''} licensing round`.trim()
    : 'Petroleum Industry Act';

const figuresIn = (text: string): string[] => text.match(/\d[\d,.]*\d|\d/g) ?? [];

/**
 * A summary names no source. Its sources are those of the paragraph that fits the question best,
 * and of others for the figures that this one does not have.
 */
function paragraphBehind({ record, text, behind }: Passage): { part?: Part; cites: Cite[] } {
  const paragraphs = record.parts.filter(({ role }) => role !== 'summary');
  if (!behind) return { cites: paragraphs.flatMap(({ cites }) => cites) };
  const has = ({ sentences }: Part, figure: string) =>
    figuresIn(sentences.join(' ')).includes(figure);
  const others = figuresIn(text)
    .filter((figure) => !has(behind, figure))
    .flatMap((figure) => paragraphs.find((part) => has(part, figure)) ?? []);
  return { part: behind, cites: [behind, ...others].flatMap(({ cites }) => cites) };
}
