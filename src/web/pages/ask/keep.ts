// Keeps the conversation while the reader looks at another page. It stays in the memory of this
// tab, which nobody else can read, and is gone when the tab is closed.
import { readAnswer } from '../../components/answer/read.ts';
import { problems } from './problems.ts';
import type { Failure, KeptTurn } from './talk.ts';

const name = 'conversation';

interface Kept {
  turns: KeptTurn[];
  /** How far the page was scrolled. */
  y: number;
}

export function keep(turns: readonly KeptTurn[], y: number): void {
  // A tab has room for hundreds of answers. When it is full, the oldest go.
  for (const some of [turns, turns.slice(-10)])
    try {
      if (some.length) sessionStorage.setItem(name, JSON.stringify({ turns: some, y }));
      else sessionStorage.removeItem(name);
      return;
    } catch {
      // Full, or the browser allows no memory. Then the conversation ends with the page.
    }
}

/** What was kept, as far as this version of the page can read it. */
export function kept(): Kept {
  try {
    const json = JSON.parse(sessionStorage.getItem(name) ?? '{}') as Partial<Kept>;
    const turns = (Array.isArray(json.turns) ? json.turns : []).flatMap((turn: KeptTurn) => {
      const { question, day, reading } = turn;
      if (typeof question !== 'string' || typeof day !== 'string') return [];
      const answer = turn.answer && readAnswer(turn.answer);
      const cameWithLink = turn.cameWithLink === true;
      return [{ question, day, reading, answer, cameWithLink, failure: readFailure(turn.failure) }];
    });
    return { turns, y: typeof json.y === 'number' ? json.y : 0 };
  } catch {
    return { turns: [], y: 0 };
  }
}

function readFailure(failure: KeptTurn['failure']): Failure | undefined {
  if (!failure) return undefined;
  if ('reason' in failure)
    return typeof failure.reason === 'string' ? { reason: failure.reason } : undefined;
  return Object.hasOwn(problems, failure.problem) ? { problem: failure.problem } : undefined;
}
