import type { TargetedSubmitEvent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  askAddress,
  longestQuestion,
  questionIn,
  tooLongQuestion,
} from '../../../shared/asking.ts';
import { formatDate } from '../../../shared/format.ts';
import { linkAddress } from '../../../shared/links.ts';
import { Answer, Turn as Frame } from '../../components/answer/answer.tsx';
import { Questions } from '../../components/answer/blocks.tsx';
import { ChangeForm } from '../../components/answer/change.tsx';
import type { ReadAnswer } from '../../components/answer/read.ts';
import { Button, TextButton } from '../../components/button/button.tsx';
import { TextField } from '../../components/field/field.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { Failed, Waiting } from '../../components/message/message.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { showAddress } from '../../lib/shown-address.ts';
import type { Example } from './examples.ts';
import { keep, kept } from './keep.ts';
import { changeReading, fieldsOf, questionOf, readingIn, readingOf } from './reading.ts';
import type { Choice, Reading } from './reading.ts';
import { send } from './send.ts';
import { Talk, type Outcome, type Problem, type Turn } from './talk.ts';

export interface ConversationProps {
  /** YYYY-MM-DD, in Lagos. */
  today: string;
  examples: readonly Example[];
  /** The measures that a reader can change to. */
  choices: readonly Choice[];
  /** What came with the form, when the question was sent without a script. */
  asked?: {
    question: string;
    reading?: Reading | undefined;
    answer?: ReadAnswer | undefined;
    /** Why the question was not asked: it is empty or too long. */
    problem?: string | undefined;
  };
}

const fieldId = 'question';
const field = () => document.querySelector<HTMLInputElement>(`#${fieldId}`);
const turnId = (turn: Pick<Turn, 'id'>) => `question-${turn.id}`;

/** The whole page: the questions of this visit with their answers, and the field for the next one. */
export default function Conversation({ today, examples, choices, asked }: ConversationProps) {
  // The worker writes the first answer, and the browser draws the same before it does anything else.
  const [turns, setTurns] = useState<readonly Turn[]>(() =>
    asked?.answer ? [{ ...asked, id: 0, day: today }] : [],
  );
  const [typed, setTyped] = useState(asked?.question ?? '');
  const [problem, setProblem] = useState(asked?.problem);
  /** For screen readers, when the focus does not move to an answer. */
  const [said, setSaid] = useState('');
  const talk = useRef<Talk | undefined>(undefined);
  /** The question whose answer gets the focus: the newest that the reader has sent. */
  const wanted = useRef<number | undefined>(undefined);
  /** What to do once the next render is on the page. */
  const after = useRef<(() => void) | undefined>(undefined);

  useLayoutEffect(() => {
    const action = after.current;
    after.current = undefined;
    action?.();
  });

  useLayoutEffect(() => {
    const own = new Talk({
      today,
      send,
      onChange: () => {
        setTurns(own.turns);
        keep(own.kept(), scrollY);
      },
      onOutcome: (turn) => {
        if (turn.failure) return giveBack(turn);
        showAddress(askAddress(turn.question), []);
        const isWanted = wanted.current === turn.id;
        if (isWanted) wanted.current = undefined;
        // Whoever types the next question already, or reads elsewhere, must not lose the place.
        if (isWanted && isIdle()) after.current = () => goTo(turn);
        else setSaid(`Answer: ${turn.answer?.title ?? ''}`);
      },
    });
    talk.current = own;
    const { turns: before, y } = kept();
    own.restore(
      before
        // The form was sent once more, or the page of its answer was loaded again.
        .filter(({ question }, index) => index < before.length - 1 || question !== asked?.question)
        .map((turn) => ({
          ...turn,
          reading: turn.reading && readingIn(new URLSearchParams({ ...turn.reading }), choices),
        })),
    );
    const question = questionIn(location.hash);
    if (asked?.answer) {
      own.add({ ...asked, id: 0, day: today });
      showAddress(askAddress(asked.question), []);
      setTyped('');
      const last = own.turns.at(-1);
      if (last && before.length) after.current = () => goTo(last);
    } else {
      const last = own.turns.at(-1);
      if (question && question !== last?.question) {
        const turn = own.ask(question);
        if (turn && before.length) after.current = () => scrollToTurn(turn);
      } else {
        // The reader left while the last answer was on its way.
        if (last && !last.answer) own.retry(last.id);
        if (isReturn()) after.current = () => scrollTo(0, y);
      }
    }

    const follow = () => {
      const next = questionIn(location.hash);
      if (next && next !== own.turns.at(-1)?.question) begin(next);
    };
    const leave = () => keep(own.kept(), scrollY);
    addEventListener('hashchange', follow);
    addEventListener('pagehide', leave);
    return () => {
      removeEventListener('hashchange', follow);
      removeEventListener('pagehide', leave);
      own.stop();
    };
  }, []);

  /** Asks a question that the reader has chosen or typed. */
  function begin(question: string) {
    const turn = talk.current?.ask(question);
    if (!turn) return;
    setProblem(undefined);
    setSaid('');
    wanted.current = turn.id;
    showAddress(askAddress(question), []);
    after.current = () => scrollToTurn(turn);
  }

  /** The question comes back into the field, unless the reader has begun another one. */
  function giveBack({ question, answer }: Turn) {
    if (!answer) setTyped((now) => now || question);
  }

  function submit(event: TargetedSubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = typed.trim().replace(/\s+/g, ' ');
    const refused = !question
      ? 'Type a question first.'
      : question.length > longestQuestion
        ? tooLongQuestion
        : undefined;
    setProblem(refused);
    if (refused) return field()?.focus();
    setTyped('');
    begin(question);
  }

  function change(turn: Turn, reading: Reading) {
    setSaid('');
    talk.current?.change(turn.id, { question: questionOf(reading, choices), reading });
  }

  function clear() {
    talk.current?.clear();
    showAddress(linkAddress('ask'), []);
    setSaid('The questions are gone.');
    after.current = () => field()?.focus();
  }

  const hasTurns = turns.length > 0;
  const examplesList = (
    <Questions
      questions={examples.map(({ question, kind }) => ({ question, note: kind }))}
      onAsk={begin}
    />
  );
  return (
    <>
      <PageTop
        title="Ask"
        lede={
          !hasTurns &&
          'Ask for a figure, a place, a permit or a term. Answers come from the records on this site and name their source.'
        }
      />
      {turns.map((turn) => (
        <OneTurn
          turn={turn}
          today={today}
          choices={choices}
          onAsk={begin}
          onChange={(reading) => change(turn, reading)}
          onRetry={() => {
            // The question went back into the field when it failed.
            setTyped((now) => (now === turn.question ? '' : now));
            wanted.current = turn.id;
            talk.current?.retry(turn.id);
          }}
          onEdit={() => {
            setTyped(turn.question);
            after.current = () => {
              field()?.focus();
              field()?.select();
            };
          }}
          key={turn.id}
        />
      ))}
      <p class="sr" role="status">
        {said}
      </p>
      <form
        class={hasTurns ? 'ask-composer ask-composer-stays' : 'ask-composer'}
        method="post"
        action={linkAddress('ask')}
        onSubmit={submit}
      >
        <TextField
          id={fieldId}
          name="q"
          label={hasTurns ? 'Your next question' : 'Your question'}
          hideLabel
          placeholder="Figure, place, permit or term"
          value={typed}
          problem={problem}
          onType={(value) => {
            setTyped(value);
            setProblem(undefined);
          }}
        />
        <Button type="submit" main>
          Ask
        </Button>
      </form>
      {hasTurns ? (
        <div class="ask-more">
          <Fold summary="Other questions you can ask">{examplesList}</Fold>
          <p class="note quiet" data-needs-script>
            Your questions stay in this tab until you close it.{' '}
            <TextButton onClick={clear}>Clear them now</TextButton>
          </p>
        </div>
      ) : (
        <section class="ask-more" aria-labelledby="examples">
          <h2 id="examples">Questions you can ask</h2>
          {examplesList}
        </section>
      )}
    </>
  );
}

interface OneTurnProps {
  turn: Turn;
  today: string;
  choices: readonly Choice[];
  onAsk: ((question: string) => void) | undefined;
  onChange: (reading: Reading) => void;
  onRetry: () => void;
  onEdit: () => void;
}

function OneTurn({ turn, today, choices, onAsk, onChange, onRetry, onEdit }: OneTurnProps) {
  const { question, answer, day, next, isWaiting, isSlow, failure } = turn;
  const id = turnId(turn);
  const failed = failure && <Failure failure={failure} hasAnswer={!!answer} onRetry={onRetry} />;
  if (!answer)
    return (
      <Frame id={id} question={question}>
        {isWaiting && (
          <div class="answer-state">
            <Waiting height="line">
              {isSlow
                ? 'This takes longer than usual. The question is still on its way.'
                : 'Looking in the records'}
            </Waiting>
          </div>
        )}
        {failed}
      </Frame>
    );
  const own = turn.reading ?? readingOf(answer.query, answer.coverage?.missing ?? [], choices);
  const reading = next?.reading ?? own;
  return (
    <Answer
      id={id}
      question={question}
      answer={answer}
      isBusy={isWaiting}
      onAsk={onAsk}
      note={
        <>
          {day !== today && (
            <p class="note">
              This answer is from {formatDate(day)}.{' '}
              <TextButton onClick={onRetry}>Ask again</TextButton>
            </p>
          )}
          {failed}
        </>
      }
      change={
        reading ? (
          <ChangeForm
            id={id}
            fields={fieldsOf(reading, choices)}
            onPick={(name, value) => onChange(changeReading(reading, name, value, choices))}
          />
        ) : (
          <p data-needs-script>
            <TextButton onClick={onEdit}>Change the question</TextButton>
          </p>
        )
      }
    />
  );
}

const problems: Readonly<Record<Problem, readonly [title: string, more: string]>> = {
  offline: ['There is no connection to this site.', 'Your question is kept.'],
  late: ['The answer did not come in time.', 'Your question is kept.'],
  broken: ['This site could not answer just now.', 'Your question is kept.'],
  unreadable: [
    'The answer came in a form that this page cannot show.',
    'The site may have changed since you opened the page. Your question is kept.',
  ],
  left: ['You left the page before the answer came.', 'Your question is kept.'],
};

interface FailureProps {
  failure: Exclude<Outcome, { answer: ReadAnswer }>;
  /** True when an earlier answer is still there. */
  hasAnswer: boolean;
  onRetry: () => void;
}

function Failure({ failure, hasAnswer, onRetry }: FailureProps) {
  if ('reason' in failure) return <Failed title={failure.reason} />;
  const [title, more] = problems[failure.problem];
  const isOld = failure.problem === 'unreadable';
  return (
    <div class="answer-state">
      <Failed
        title={title}
        retry={
          <Button onClick={isOld ? () => location.reload() : onRetry}>
            {isOld ? 'Load the page again' : 'Try again'}
          </Button>
        }
      >
        {hasAnswer ? 'Below is the answer from before.' : more}
      </Failed>
    </div>
  );
}

// ---------- The place on the page ----------

const elementOf = (turn: Turn, part = '') =>
  document.querySelector<HTMLElement>(`#${turnId(turn)}${part}`);

const scrollToTurn = (turn: Turn) => elementOf(turn)?.scrollIntoView({ block: 'start' });

/** The question at the top of the screen, and the focus on its answer. A screen reader reads it. */
function goTo(turn: Turn) {
  elementOf(turn, '-answer')?.focus({ preventScroll: true });
  scrollToTurn(turn);
}

/** True when the reader waits: the field is empty, and the focus is where the question was sent. */
function isIdle(): boolean {
  const { activeElement } = document;
  if (field()?.value) return false;
  return (
    !activeElement ||
    activeElement === document.body ||
    activeElement.matches('main, main button, main [tabindex="-1"], #question')
  );
}

/** True after the Back button and after loading the page again. */
function isReturn(): boolean {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return entry?.type === 'back_forward' || entry?.type === 'reload';
}
