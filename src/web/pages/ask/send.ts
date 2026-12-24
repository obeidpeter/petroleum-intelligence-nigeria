// Sends one question to this site, in the body of the request, and says what became of it.
import { readAnswer } from '../../components/answer/read.ts';
import type { Outcome, Send } from './talk.ts';

/** Milliseconds. Phones on a weak connection need some, and nobody waits for ever. */
const times = { slow: 5000, late: 25_000 };

export const send: Send = async (question, signal, onSlow) => {
  const request = new AbortController();
  const stop = () => request.abort();
  signal.addEventListener('abort', stop);
  let isLate = false;
  const slow = setTimeout(onSlow, times.slow);
  const late = setTimeout(() => {
    isLate = true;
    stop();
  }, times.late);
  try {
    const response = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
      signal: request.signal,
    });
    return await read(response);
  } catch {
    return { problem: isLate ? 'late' : 'offline' };
  } finally {
    clearTimeout(slow);
    clearTimeout(late);
    signal.removeEventListener('abort', stop);
  }
};

async function read(response: Response): Promise<Outcome> {
  const text = await response.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { problem: response.ok ? 'unreadable' : 'broken' };
  }
  if (response.ok) {
    const answer = readAnswer(json);
    return answer ? { answer } : { problem: 'unreadable' };
  }
  const { error } = (json ?? {}) as { error?: unknown };
  // Only a refusal says something about the question. The reader can do nothing about the others.
  const isRefused = [400, 413, 422].includes(response.status);
  return isRefused && typeof error === 'string' ? { reason: error } : { problem: 'broken' };
}
