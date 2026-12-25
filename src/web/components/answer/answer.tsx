import type { ComponentChildren } from 'preact';
import { askAddress } from '../../../shared/asking.ts';
import { CopyButton } from '../button/button.tsx';
import { LegalNote } from '../legal-note/legal-note.tsx';
import { AddressLink } from '../link/address-link.tsx';
import { SiteLink } from '../link/site-link.tsx';
import { arrange, longestTitle, type Arranged } from './arrange.ts';
import { AnswerBlock, LongText, Part, Questions, Rest, Standing, type OnAsk } from './blocks.tsx';
import { citeAnswer, tellAnswer } from './citation.ts';
import { MonthlyChart } from './monthly-chart.tsx';
import { questionsIn, type ReadAnswer, type ReadBlock } from './read.ts';
import { AnswerSources } from './sources.tsx';

interface FrameProps {
  /** Different for every question on the page. A link can lead to it. */
  id: string;
  question: string;
  /** What stands in the margin on a wide screen, and right below the answer on a phone. */
  side?: ComponentChildren;
  /** What only some readers need. It follows the margin on a phone. */
  more?: ComponentChildren;
  /** True while a newer answer is on its way to this place. */
  isBusy?: boolean | undefined;
  children: ComponentChildren;
}

/** One question with what stands below it: an answer, a sign that it is on its way, or a problem. */
export const Turn = ({ id, question, side, more, isBusy, children }: FrameProps) => (
  <section
    class={isBusy ? 'answer answer-busy' : 'answer'}
    id={id}
    aria-labelledby={`${id}-question`}
    aria-busy={isBusy ? true : undefined}
  >
    <div class="answer-main">
      {/* The word is there for everybody: a link can bring a question that its reader never wrote. */}
      <h2 class="answer-question" id={`${id}-question`}>
        Question: {question}
      </h2>
      {children}
    </div>
    {side && (
      <aside class="side answer-side" aria-label={`Sources for “${question}”`}>
        {side}
      </aside>
    )}
    {more && <div class="answer-more">{more}</div>}
  </section>
);

interface Props extends Pick<FrameProps, 'id' | 'question' | 'isBusy'> {
  answer: ReadAnswer;
  /** Above the answer: that it is from an earlier day, for example. */
  note?: ComponentChildren;
  /** How to change what the question was read as. */
  change?: ComponentChildren;
  /** While another answer is on its way: the words for that, in the place of how it was read. */
  state?: string | undefined;
  /** Links past the rest of the answer, for readers who do not use a mouse. */
  skip?: ComponentChildren;
  onAsk?: OnAsk;
}

/** So many of the pages that help further stand right below the answer. */
const mostLinks = 2;

/**
 * An answer of the assistant under its question. A refusal and a question back are answers too and
 * look the same. The order is that of the reader's questions: what is it, is this what I meant, who
 * says so, how do I pass it on, how was it worked out, where can I read more.
 */
export function Answer({ id, question, answer, note, change, state, skip, onAsk, isBusy }: Props) {
  const { kind, title, interpretation, blocks, coverage, citations, options, links } = answer;
  const { figure, lead, near, far } = arrange(answer);
  const figures = blocks.filter((block) => block.type === 'stat');
  const toBlock = (isNear: boolean) => (block: ReadBlock) => {
    const index = blocks.indexOf(block);
    const isExplained =
      block.type === 'stat' && figures.find(({ unit }) => unit === block.unit) !== block;
    const body = (
      <AnswerBlock
        id={`${id}-${index}`}
        block={block}
        onAsk={onAsk}
        explain={!isExplained}
        isNear={isNear}
        key={index}
      />
    );
    return kind === 'answer' && block.type === 'table' && block.label === 'Monthly values' ? (
      <div key={index}>
        <MonthlyChart table={block} series={answer.query?.measures[0] ?? ''} />
        {body}
      </div>
    ) : (
      body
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
  const isStuck = kind !== 'answer' && !links.length && !offers.length;
  // Below one figure its months are an explanation. Below several they say how final the answer is.
  const months = figure ? coverage : undefined;
  const hasMore = far.length > 0 || months !== undefined;
  const count = hasMore && links.length > mostLinks + 1 ? mostLinks : links.length;
  const isLegal = kind === 'answer' && isAboutLaw(answer);
  return (
    <Turn
      id={id}
      question={question}
      isBusy={isBusy}
      side={
        (citations.length > 0 || isLegal) && (
          <>
            {citations.length > 0 && (
              <>
                <AnswerSources citations={citations} />
                <div>
                  <CopyButton
                    from={`#${id}-citation`}
                    said="Answer and sources copied."
                    withAddress={askAddress(question)}
                  >
                    Copy with citation
                  </CopyButton>
                  <Rest label="Show the citation" about="">
                    <p class="answer-citation" id={`${id}-citation`}>
                      {citeAnswer(question, answer)}
                    </p>
                  </Rest>
                </div>
              </>
            )}
            {isLegal && (
              <LegalNote law="The documents named here are the law, and the regulator decides each case." />
            )}
          </>
        )
      }
      more={
        hasMore && (
          <>
            {months && (
              <Part label={months.missing.length ? 'What is missing' : 'Months'}>
                <LongText text={months.text} about="Months" most={260} />
              </Part>
            )}
            {far.map(toBlock(false))}
            {count < links.length && <Links links={links.slice(count)} />}
          </>
        )
      }
    >
      {note}
      {/* It gets the focus once the answer has come, and a screen reader then says its name. */}
      <div id={`${id}-answer`} role="group" tabindex={-1} aria-label={tellAnswer(answer)}>
        <Title title={title} lead={lead} />
        {figure && (
          <p class="answer-standing">
            <Standing {...figure} above={title} explain={title.includes(figure.unit)} />
            {figure.more?.map((text) => ` ${text}`)}
          </p>
        )}
        {lead && <Lead {...lead} />}
        {coverage && !figure && (
          <div class="answer-standing">
            <LongText text={coverage.text} about="Months" most={260} />
          </div>
        )}
      </div>
      {skip}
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
          {(interpretation || state) && (
            <p class={state && 'answer-read-busy'}>
              {state && <span>{state}</span>}
              {interpretation && (
                <span>
                  <span class="answer-label">Read as</span> {interpretation}
                </span>
              )}
            </p>
          )}
          {change}
        </div>
      )}
      {near.map(toBlock(true))}
      <Links links={links.slice(0, count)} isStuck={isStuck} />
    </Turn>
  );
}

/** Questions about permits, fees, duties and penalties, by what the assistant read them as. */
const isAboutLaw = ({ query }: ReadAnswer) =>
  query !== undefined && ['route', 'regulator', 'content'].includes(query.intent);

/** The largest text is the answer. When the title only names a thing, that is the sentence below. */
function Title({ title, lead }: { title: string; lead: Arranged['lead'] }) {
  if (lead?.isAnswer)
    return (
      <>
        <p class="answer-name">{title}</p>
        <p class="answer-title">{lead.first}</p>
      </>
    );
  return (
    <p class={title.length > longestTitle ? 'answer-title answer-title-long' : 'answer-title'}>
      {title}
    </p>
  );
}

function Lead({ label, first, rest, more, isAnswer }: NonNullable<Arranged['lead']>) {
  const text = isAnswer ? rest : [first, rest].filter(Boolean).join(' ');
  if (!text && !more.length) return null;
  return (
    <div class="answer-lead">
      {label && !isAnswer && <h3 class="answer-label">{label}</h3>}
      {text && <LongText text={text} about={label} most={520} />}
      {more.map((own) => (
        <p key={own}>{own}</p>
      ))}
    </div>
  );
}

function Links({ links, isStuck = false }: Pick<ReadAnswer, 'links'> & { isStuck?: boolean }) {
  if (!links.length && !isStuck) return null;
  return (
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
  );
}
