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

/** A question with how it is read, when the reader chose that in the fields of an answer. */
export interface Asked {
  question: string;
  reading?: Reading | undefined;
}

export interface Turn extends Asked {
  id: number;
  /** The day in Lagos on which it was answered. */
  day: string;
  answer?: ReadAnswer | undefined;
  /** Another question for the same place, whose answer is on its way or did not come. */
  next?: Asked | undefined;
  isWaiting?: boolean | undefined;
  /** True once the answer takes longer than usual. */
  isSlow?: boolean | undefined;
  failure?: Exclude<Outcome, { answer: ReadAnswer }> | undefined;
}

/** What is kept while the reader is on another page. */
export type KeptTurn = Pick<Turn, 'question' | 'reading' | 'day' | 'answer'>;

export type Send = (question: string, signal: AbortSignal, onSlow: () => void) => Promise<Outcome>;

interface Options {
  /** The day in Lagos. */
  today: string;
  send: Send;
  /** After every change. */
  onChange: () => void;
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
    const turns = kept.map(({ question, reading, day, answer }) => ({
      id: ++this.#lastId,
      question,
      reading,
      day,
      answer,
      ...(answer ? {} : { failure: { problem: 'left' as const } }),
    }));
    this.#show([...turns, ...this.turns]);
  }

  /** An answer that the page came with. Its id is 0, which no other turn has. */
  add(turn: Turn): void {
    this.#show([...this.turns, turn]);
  }

  /** Asks a question below the others. Pressing twice asks once. */
  ask(question: string): Turn | undefined {
    const last = this.turns.at(-1);
    if (last?.question === question && !last.answer) {
      if (!last.isWaiting) this.#start(last.id, { question });
      return this.#find(last.id);
    }
    const turn = { id: ++this.#lastId, question, day: this.#options.today };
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
    return this.turns.map(({ question, reading, day, answer }) => ({
      question,
      reading,
      day,
      answer,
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
    this.#update(id, { next: asked, isWaiting: true, isSlow: false, failure: undefined });
    const isCurrent = () => this.#requests.get(id) === request;
    void this.#options
      .send(asked.question, request.signal, () => {
        if (isCurrent()) this.#update(id, { isSlow: true });
      })
      .then((outcome) => {
        // A later choice for the same place has its own request.
        if (!isCurrent()) return;
        this.#requests.delete(id);
        const done = { isWaiting: false, isSlow: false };
        if ('answer' in outcome)
          this.#update(id, {
            ...done,
            ...asked,
            reading: asked.reading,
            answer: outcome.answer,
            day: this.#options.today,
            next: undefined,
          });
        else this.#update(id, { ...done, failure: outcome });
        const turn = this.#find(id);
        if (turn) this.#options.onOutcome(turn);
      });
  }
}
