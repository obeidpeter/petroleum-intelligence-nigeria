import type { ComponentChildren } from 'preact';
import { askAddress } from '../../../shared/asking.ts';
import { CopyButton } from '../button/button.tsx';
import { AddressLink } from '../link/address-link.tsx';
import { SiteLink } from '../link/site-link.tsx';
import {
  AnswerBlock,
  isInTitle,
  LongText,
  Part,
  Questions,
  Rest,
  Standing,
  type OnAsk,
} from './blocks.tsx';
import { citeAnswer } from './citation.ts';
import { questionsIn, type ReadAnswer, type ReadBlock } from './read.ts';
import { AnswerSources } from './sources.tsx';

interface FrameProps {
  /** Different for every question on the page. A link can lead to it. */
  id: string;
  question: string;
  /** What stands in the margin on a wide screen. */
  side?: ComponentChildren;
  /** What follows the margin on a phone. */
  next?: ComponentChildren;
  /** True while a newer answer is on its way to this place. */
  isBusy?: boolean | undefined;
  children: ComponentChildren;
}

/** One question with what stands below it: an answer, a sign that it is on its way, or a problem. */
export const Turn = ({ id, question, side, next, isBusy, children }: FrameProps) => (
  <section
    class={isBusy ? 'answer answer-busy' : 'answer'}
    id={id}
    aria-labelledby={`${id}-question`}
    aria-busy={isBusy ? true : undefined}
  >
    <div class="answer-main">
      <h2 class="answer-question" id={`${id}-question`}>
        <span class="sr">Question: </span>
        {question}
      </h2>
      {children}
    </div>
    {side && (
      <aside class="side answer-side" aria-label={`Sources for “${question}”`}>
        {side}
      </aside>
    )}
    {next && <div class="answer-next">{next}</div>}
  </section>
);

interface Props extends Pick<FrameProps, 'id' | 'question' | 'isBusy'> {
  answer: ReadAnswer;
  /** Above the answer: that it is from an earlier day, for example. */
  note?: ComponentChildren;
  /** How to change what the question was read as. */
  change?: ComponentChildren;
  onAsk?: OnAsk;
}

/**
 * An answer of the assistant under its question. A refusal and a question back are answers too and
 * look the same. The order is that of the reader's questions: what is it, is this what I meant, how
 * was it worked out, what is missing, who says so, where can I read more, how do I pass it on.
 */
export function Answer({ id, question, answer, note, change, onAsk, isBusy }: Props) {
  const { kind, title, interpretation, blocks, coverage, citations, options } = answer;
  const [first] = blocks;
  // A text at the start is a part of the answer: a definition, or why there is no figure.
  const lead = first?.type === 'text' ? first : undefined;
  const figures = blocks.filter((block) => block.type === 'stat');
  const [figure] = figures;
  const isRepeated = figures.length === 1 && figure !== undefined && isInTitle(title, figure);
  const others = blocks.filter((block) => block !== lead && !(isRepeated && block === figure));
  // What is missing belongs to the figures, and stands before what is said about them.
  const texts = others.findIndex((block) => block.type === 'text');
  const end = texts < 0 ? others.length : texts;
  const toBlock = (block: ReadBlock) => {
    const index = blocks.indexOf(block);
    const isExplained =
      block.type === 'stat' && figures.find(({ unit }) => unit === block.unit) !== block;
    return (
      <AnswerBlock
        id={`${id}-${index}`}
        block={block}
        onAsk={onAsk}
        explain={!isExplained}
        key={index}
      />
    );
  };
  const offers = [
    ...options.map(({ label, question: own }) => ({ question: own, label })),
    ...(kind === 'answer' ? [] : blocks)
      .flatMap((block) => (block.type === 'text' ? questionsIn(block.text) : []))
      .filter((own) => own !== question)
      .map((own) => ({ question: own, label: own })),
  ];
  // Without anything to choose from, somebody who was refused would be stuck.
  const isStuck = kind !== 'answer' && !answer.links.length && !offers.length;
  return (
    <Turn
      id={id}
      question={question}
      isBusy={isBusy}
      side={citations.length > 0 && <AnswerSources citations={citations} />}
      next={
        <>
          <Links links={answer.links} isStuck={isStuck} />
          {citations.length > 0 && (
            <div>
              <CopyButton
                from={`#${id}-citation`}
                said="Answer and sources copied."
                withAddress={askAddress(question)}
              >
                Copy with citation
              </CopyButton>
              <Rest label="Show the text" about="Citation">
                <p class="answer-citation" id={`${id}-citation`}>
                  {citeAnswer(question, answer)}
                </p>
              </Rest>
            </div>
          )}
        </>
      }
    >
      {note}
      <p
        class={title.length > 100 ? 'answer-title answer-title-long' : 'answer-title'}
        id={`${id}-answer`}
        tabindex={-1}
      >
        {title}
      </p>
      {isRepeated && figure.type === 'stat' && (
        <p class="answer-standing">
          <Standing {...figure} above={title} />
          {figure.more?.map((text) => ` ${text}`)}
        </p>
      )}
      {lead && (
        <div class="answer-lead">
          {lead.label && <h3 class="answer-label">{lead.label}</h3>}
          <LongText text={lead.text} about={lead.label} most={520} />
          {lead.more?.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      )}
      {offers.length > 0 && (
        <Questions
          questions={offers.map(({ question: own, label }) => ({
            question: own,
            label,
            ...(own === label ? {} : { note: own }),
          }))}
          onAsk={onAsk}
        />
      )}
      {(interpretation || change) && (
        <div class="answer-reading">
          {interpretation && (
            <p>
              <span class="answer-label">Read as</span> {interpretation}
            </p>
          )}
          {change}
        </div>
      )}
      {(others.length > 0 || coverage) && (
        <>
          {others.slice(0, end).map(toBlock)}
          {coverage && (
            <Part label={coverage.missing.length ? 'What is missing' : 'Months'}>
              <LongText text={coverage.text} about="Months" most={260} />
            </Part>
          )}
          {others.slice(end).map(toBlock)}
        </>
      )}
    </Turn>
  );
}

const Links = ({ links, isStuck }: Pick<ReadAnswer, 'links'> & { isStuck: boolean }) => (
  <>
    {(links.length > 0 || isStuck) && (
      <ul class="answer-rows" role="list">
        {links.map(({ label, href }) => (
          <li key={`${label} ${href}`}>
            <AddressLink href={href}>{label}</AddressLink>
          </li>
        ))}
        {isStuck && (
          <>
            <li>
              <SiteLink to="guide/about-coverage">
                What this site covers and what it does not
              </SiteLink>
            </li>
            <li>
              <SiteLink to="search">Search this site</SiteLink>
            </li>
          </>
        )}
      </ul>
    )}
  </>
);
