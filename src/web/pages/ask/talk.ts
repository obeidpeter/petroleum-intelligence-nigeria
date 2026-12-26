// The conversation of one visit: every question with its answer, or with what went wrong. It knows
// no element and no clock, so a test can hold it without a browser.
import type { ReadAnswer } from '../../components/answer/read.ts';
import type { Reading } from './reading.ts';

export type Problem =
  /** The request never reached the site. */
  | 'offline'
  /** No answer in time. */
  | 'late'
  /** The site answered with an error. */
  | 'broken'
  /** The answer is in a form that this page cannot show. */
  | 'unreadable'
  /** The reader left before the answer came. */
  | 'left';

/** What came back for a question. `reason` is what the site says about a question it refuses. */
export type Outcome = { answer: ReadAnswer } | { problem: Problem } | { reason: string };

export type Failure = Exclude<Outcome, { answer: ReadAnswer }>;

/** A question with how it is read, when the reader chose that in the fields of an answer. */
export interface Asked {
  question: string;
  reading?: Reading | undefined;
}

export interface Turn extends Asked {
  id: number;
  /** The short words typed for this full question. They stay on this page only. */
  followUp?: string | undefined;
  /** The day in Lagos on which it was answered. */
  day: string;
  answer?: ReadAnswer | undefined;
  /** True for a question that stood in the address when the page was opened. */
  cameWithLink?: boolean | undefined;
  /** Another question for the same place, whose answer is on its way or did not come. */
  next?: Asked | undefined;
  isWaiting?: boolean | undefined;
  /** True once the answer takes longer than usual. */
  isSlow?: boolean | undefined;
  failure?: Failure | undefined;
  /** True for what the reader has seen on an earlier visit to the page, until it is asked again. */
  isKept?: boolean | undefined;
}

/** What is kept while the reader is on another page. */
export type KeptTurn = Pick<
  Turn,
  'question' | 'reading' | 'day' | 'answer' | 'cameWithLink' | 'failure'
>;

export type Send = (question: string, signal: AbortSignal, onSlow: () => void) => Promise<Outcome>;

interface Options {
  /** The day in Lagos. */
  today: string;
  send: Send;
  /** After every change. */
  onChange: () => void;
  /** Once an answer takes longer than usual. */
  onSlow?: () => void;
  /** Once a request has ended. The reader has to hear about it. */
  onOutcome: (turn: Turn) => void;
}

export class Talk {
  turns: readonly Turn[] = [];
  readonly #options: Options;
  /** The requests under way, by the turn that waits for them. */
  readonly #requests = new Map<number, AbortController>();
  #lastId = 0;

  constructor(options: Options) {
    this.#options = options;
  }

  /** Puts turns in front that the reader has seen before. */
  restore(kept: readonly KeptTurn[]): void {
    const turns = kept.map((turn) => ({
      ...turn,
      id: ++this.#lastId,
      isKept: true,
      failure: turn.answer ? undefined : (turn.failure ?? { problem: 'left' as const }),
    }));
    this.#show([...turns, ...this.turns]);
  }

  /** An answer that the page came with. Its id is 0, which no other turn has. */
  add(turn: Turn): void {
    this.#show([...this.turns, turn]);
  }

  /** The newest turn with this question, wherever it stands in the conversation. */
  latest(question: string): Turn | undefined {
    return this.turns.filter((turn) => turn.question === question).at(-1);
  }

  /** Asks a question below the others. Pressing twice asks once. */
  ask(question: string, more: Pick<Turn, 'cameWithLink' | 'followUp'> = {}): Turn | undefined {
    const last = this.turns.at(-1);
    if (last?.question === question && !last.answer) {
      if (!last.isWaiting) this.#start(last.id, { question });
      return this.#find(last.id);
    }
    const turn = { ...more, id: ++this.#lastId, question, day: this.#options.today };
    this.#show([...this.turns, turn]);
    this.#start(turn.id, { question });
    return this.#find(turn.id);
  }

  /** Asks again in the place of an answer, which stays there until the new one has come. */
  change(id: number, asked: Asked): void {
    if (this.#find(id)) this.#start(id, asked);
  }

  retry(id: number): void {
    const turn = this.#find(id);
    if (turn) this.#start(id, turn.next ?? { question: turn.question, reading: turn.reading });
  }

  clear(): void {
    this.stop();
    this.#show([]);
  }

  /** For the end of the page. No outcome is reported any more. */
  stop(): void {
    for (const request of this.#requests.values()) request.abort();
    this.#requests.clear();
  }

  kept(): KeptTurn[] {
    // An answer that could not be replaced is still one. Without an answer, the reason is kept.
    return this.turns.map(({ question, reading, day, answer, cameWithLink, failure }) => ({
      question,
      reading,
      day,
      answer,
      cameWithLink,
      ...(answer ? {} : { failure }),
    }));
  }

  #find(id: number): Turn | undefined {
    return this.turns.find((turn) => turn.id === id);
  }

  #show(turns: readonly Turn[]): void {
    this.turns = turns;
    this.#options.onChange();
  }

  #update(id: number, changes: Partial<Turn>): void {
    this.#show(this.turns.map((turn) => (turn.id === id ? { ...turn, ...changes } : turn)));
  }

  #start(id: number, asked: Asked): void {
    this.#requests.get(id)?.abort();
    const request = new AbortController();
    this.#requests.set(id, request);
    this.#update(id, {
      next: asked,
      isWaiting: true,
      isSlow: false,
      isKept: false,
      failure: undefined,
    });
    const isCurrent = () => this.#requests.get(id) === request;
    void this.#options
      .send(asked.question, request.signal, () => {
        if (!isCurrent()) return;
        this.#update(id, { isSlow: true });
        this.#options.onSlow?.();
      })
      .then((outcome) => {
        // A later choice for the same place has its own request.
        if (!isCurrent()) return;
        this.#requests.delete(id);
        const done = { isWaiting: false, isSlow: false };
        if ('answer' in outcome) {
          const previous = this.#find(id);
          this.#update(id, {
            ...done,
            ...asked,
            followUp: previous?.question === asked.question ? previous.followUp : undefined,
            reading: asked.reading,
            answer: outcome.answer,
            day: this.#options.today,
            next: undefined,
          });
        } else this.#update(id, { ...done, failure: outcome });
        const turn = this.#find(id);
        if (turn) this.#options.onOutcome(turn);
      });
  }
}
