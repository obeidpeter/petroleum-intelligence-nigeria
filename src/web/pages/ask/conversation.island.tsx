import type { TargetedSubmitEvent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { askAddress, cleanQuestion, problemWith, questionIn } from '../../../shared/asking.ts';
import { formatDate } from '../../../shared/format.ts';
import { linkAddress } from '../../../shared/links.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { Answer, Turn as Frame } from '../../components/answer/answer.tsx';
import { Questions } from '../../components/answer/blocks.tsx';
import { ChangeForm } from '../../components/answer/change.tsx';
import { tellAnswer } from '../../components/answer/citation.ts';
import type { ReadAnswer } from '../../components/answer/read.ts';
import { Button, TextButton } from '../../components/button/button.tsx';
import { TextField } from '../../components/field/field.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { JumpLink } from '../../components/link/site-link.tsx';
import { Failed, Waiting } from '../../components/message/message.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { showAddress } from '../../lib/shown-address.ts';
import type { Example } from './examples.ts';
import { followUp, subjectOf } from './follow-up.ts';
import { keep, kept } from './keep.ts';
import { problems } from './problems.ts';
import {
  changeReading,
  describeFit,
  fieldsOf,
  fitReading,
  questionOf,
  readingIn,
  readingOf,
} from './reading.ts';
import type { Choice, Reading } from './reading.ts';
import { send } from './send.ts';
import { Talk, type Failure, type Turn } from './talk.ts';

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
const waiting = 'Looking in the records';
const waitingLong = 'This takes longer than usual. The question is still on its way.';
const turnId = (turn: Pick<Turn, 'id'>) => `question-${turn.id}`;

/** The whole page: the questions of this visit with their answers, and the field for the next one. */
export default function Conversation({ today, examples, choices, asked }: ConversationProps) {
  // The worker writes the first answer, and the browser draws the same before it does anything else.
  const [turns, setTurns] = useState<readonly Turn[]>(() =>
    asked?.answer ? [{ ...asked, id: 0, day: today }] : [],
  );
  const [typed, setTyped] = useState(asked?.question ?? '');
  const [problem, setProblem] = useState(asked?.problem);
  const [said, say] = useSpoken();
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
      onSlow: () => say(waitingLong),
      onOutcome: (turn) => {
        if (turn.failure) return giveBack(turn);
        showAddress(askAddress(turn.question), []);
        const isWanted = wanted.current === turn.id;
        if (isWanted) wanted.current = undefined;
        // Whoever types the next question already, or reads elsewhere, must not lose the place.
        if (isWanted && isIdle()) {
          say('');
          after.current = () => goTo(turn);
        } else {
          const moved = turn.reading ? describeFit(turn.reading, choices) : '';
          say(`Answer: ${turn.answer ? tellAnswer(turn.answer) : ''} ${moved}`.trim());
        }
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
      // After a change in an earlier answer, the address names that question and not the last one.
      const named = question ? own.latest(question) : undefined;
      if (question && !named) {
        if (isRefused(question)) return;
        // The search box at the top of a page leads here with words that the reader has typed.
        const cameWithLink = !document.referrer.startsWith(`${location.origin}/`);
        const turn = own.ask(question, { cameWithLink });
        if (turn && before.length) after.current = () => scrollToTurn(turn);
      } else {
        // The reader left while an answer was on its way, or comes back with a connection.
        for (const turn of new Set([named, own.turns.at(-1)]))
          if (turn && !turn.answer && !isRefusal(turn.failure)) own.retry(turn.id);
        if (isReturn()) after.current = () => scrollTo(0, y);
        else if (named && before.length > 1) after.current = () => scrollToTurn(named);
      }
    }
  }, []);

  useLayoutEffect(() => {
    const own = talk.current;
    if (!own) return;
    // The search box at the top of this page leads here as well, and so do Back and Forward.
    const follow = () => {
      const next = questionIn(location.hash);
      if (!next) return;
      const named = own.latest(next);
      if (named?.answer || named?.isWaiting) return goTo(named);
      if (!isRefused(next)) begin(next);
    };
    const leave = () => keep(own.kept(), scrollY);
    addEventListener('hashchange', follow);
    addEventListener('pagehide', leave);
    addEventListener('beforeprint', openFolds);
    addEventListener('afterprint', closeFolds);
    return () => {
      removeEventListener('hashchange', follow);
      removeEventListener('pagehide', leave);
      removeEventListener('beforeprint', openFolds);
      removeEventListener('afterprint', closeFolds);
      own.stop();
    };
  }, []);

  /** Says at the field why a question is not asked. It is not sent, and nothing of it is kept. */
  function isRefused(question: string): boolean {
    const reason = problemWith(question);
    setProblem(reason);
    if (reason) {
      say(reason);
      showAddress(linkAddress('ask'), []);
    }
    return reason !== undefined;
  }

  /** Asks a question that the reader has chosen or typed. */
  function begin(question: string, short?: string) {
    const turn = talk.current?.ask(question, { followUp: short });
    if (!turn) return;
    setProblem(undefined);
    say(waiting);
    wanted.current = turn.id;
    showAddress(askAddress(question), []);
    after.current = () => scrollToTurn(turn);
  }

  /** The question comes back into the field, unless the reader has begun another one. */
  function giveBack(turn: Turn) {
    say('');
    if (!turn.answer) setTyped((now) => now || turn.question);
    // The button that sent the question may be gone, and the focus with it.
    if (document.activeElement && document.activeElement !== document.body) return;
    after.current = () => (elementOf(turn, ' .answer-state button') ?? field())?.focus();
  }

  function submit(event: TargetedSubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const refused = problemWith(question);
    setProblem(refused);
    if (refused) {
      // The field says it when it gets the focus. When it has the focus already, nothing would.
      say(document.activeElement === field() ? refused : '');
      return field()?.focus();
    }
    setTyped('');
    if (expanded) begin(expanded, question);
    else begin(question);
  }

  function change(turn: Turn, reading: Reading) {
    say(waiting);
    const question = questionOf(fitReading(reading, choices), choices);
    talk.current?.change(turn.id, { question, reading });
  }

  function clear() {
    talk.current?.clear();
    showAddress(linkAddress('ask'), []);
    say('The questions are gone from this page.');
    after.current = () => field()?.focus();
  }

  const hasTurns = turns.length > 0;
  const subject = subjectOf(turns.at(-1), choices);
  const question = cleanQuestion(typed);
  const expanded = followUp(question, subject, choices);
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
            say(waiting);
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
          placeholder={hasTurns ? 'Ask another question' : 'Figure, place, permit or term'}
          hint={
            subject && (
              <span data-needs-script>
                {expanded
                  ? `I’ll ask “${expanded}”`
                  : `Follow up on ${subject.choice.inText} in ${formatPeriod(subject.month)}, or ask a new question.`}
              </span>
            )
          }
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
      {!hasTurns && (
        <p class="note quiet" data-without-script>
          A link that holds a question needs JavaScript. Type the question here instead.
        </p>
      )}
      {hasTurns ? (
        <div class="ask-more">
          <Fold summary="Other questions you can ask">{examplesList}</Fold>
          <p class="note quiet" data-needs-script>
            After one monthly figure, try “Previous month?”, “Compare with March 2025” or “How about
            gas flaring?” A month without a year uses the year of that figure.
          </p>
          <p class="note quiet" data-needs-script>
            This tab keeps your questions until you close it. The history of your browser lists them
            too. <TextButton onClick={clear}>Clear them from this page</TextButton>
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
  const { question, answer, day, next, isWaiting, isSlow, isKept, failure, cameWithLink } = turn;
  const id = turnId(turn);
  const state = isSlow ? waitingLong : waiting;
  const origin = turn.followUp ? (
    <p class="note quiet">You asked “{turn.followUp}”</p>
  ) : (
    cameWithLink && <p class="note quiet">This question came with the link you opened.</p>
  );
  const failed = failure && (
    <FailureNote failure={failure} hasAnswer={!!answer} isKept={!!isKept} onRetry={onRetry} />
  );
  if (!answer)
    return (
      <Frame id={id} question={question}>
        {origin}
        {isWaiting && (
          <div class="answer-state">
            <Waiting height="line" live={false}>
              {state}
            </Waiting>
          </div>
        )}
        {failed}
      </Frame>
    );
  // What the reader has chosen may not exist for the measure. What the question named stands as it is.
  const chosen = next?.reading ?? turn.reading;
  const wish = chosen ?? readingOf(answer.query, answer.coverage?.missing ?? [], choices);
  const shown = chosen ? fitReading(chosen, choices) : wish;
  const moved = chosen && describeFit(chosen, choices);
  return (
    <Answer
      id={id}
      question={question}
      answer={answer}
      isBusy={isWaiting}
      state={isWaiting ? state : undefined}
      onAsk={onAsk}
      note={
        <>
          {origin}
          {day !== today && (
            <p class="note">
              This answer is from {formatDate(day)}.{' '}
              <TextButton onClick={onRetry}>Ask again</TextButton>
            </p>
          )}
          {failed}
        </>
      }
      skip={
        <p class="ask-skip">
          <JumpLink to={fieldId} onFollow={() => field()?.focus()}>
            To the field for the next question
          </JumpLink>
        </p>
      }
      change={
        wish && shown ? (
          <>
            <ChangeForm
              id={id}
              about={question}
              fields={fieldsOf(shown, choices)}
              onPick={(name, value) => onChange(changeReading(wish, name, value, choices))}
            />
            {moved && <p>{moved}</p>}
          </>
        ) : (
          <p data-needs-script>
            <TextButton onClick={onEdit}>Change the question</TextButton>
          </p>
        )
      }
    />
  );
}

interface FailureProps {
  failure: Failure;
  /** True when an earlier answer is still there. */
  hasAnswer: boolean;
  /** True when the reader has heard of it on an earlier visit. */
  isKept: boolean;
  onRetry: () => void;
}

function FailureNote({ failure, hasAnswer, isKept, onRetry }: FailureProps) {
  if (isRefusal(failure))
    return (
      <div class="answer-state">
        <Failed title={failure.reason} live={!isKept} />
      </div>
    );
  const [title, more] = problems[failure.problem];
  const isOld = failure.problem === 'unreadable';
  return (
    <div class="answer-state">
      <Failed
        title={title}
        live={!isKept}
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

/** The site has said why it does not answer this question, so asking again changes nothing. */
const isRefusal = (failure: Failure | undefined): failure is { reason: string } =>
  failure !== undefined && 'reason' in failure;

/**
 * The line for screen readers, for whatever does not get the focus. It is empty for a moment before
 * each text, so that the same words are read out again.
 */
function useSpoken(): readonly [said: string, say: (text: string) => void] {
  const [said, setSaid] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return [
    said,
    (text) => {
      clearTimeout(timer.current);
      setSaid('');
      if (text) timer.current = setTimeout(() => setSaid(text), 50);
    },
  ];
}

// ---------- Paper ----------

/** Paper shows what is closed on the screen. A style alone does it in new browsers only. */
function openFolds() {
  for (const fold of document.querySelectorAll<HTMLDetailsElement>('.answer-rest:not([open])')) {
    fold.open = true;
    fold.dataset['forPaper'] = '';
  }
}

function closeFolds() {
  for (const fold of document.querySelectorAll<HTMLDetailsElement>('[data-for-paper]')) {
    fold.open = false;
    delete fold.dataset['forPaper'];
  }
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
