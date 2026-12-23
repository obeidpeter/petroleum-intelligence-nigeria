import { useEffect, useRef, useState } from 'preact/hooks';
import type { Answer } from '../../../shared/types.ts';
import type { PageProps } from '../../app/page.ts';
import { Icon } from '../../components/icon/icon.tsx';
import { PageHeader } from '../../components/page-header/page-header.tsx';
import { useFocusAfterRender } from '../../lib/focus.ts';
import { fetchJson } from '../../lib/fetch-json.ts';
import type { Memory } from '../../lib/memory.ts';
import { AnswerView } from './answer-view.tsx';
import './assistant.css';

const samples = [
  'What was peak crude oil output?',
  'What share of gross gas was sold domestically in August 2026?',
  'How much capital do I need for LPG distribution?',
  'Compare oil and condensate in October and November 2026',
  'Chart domestic gas sales in July and August 2026',
  'Draft a briefing on crude oil in November 2026',
  'What does MMSCF mean?',
  'Where are the gas processing plants?',
  'How much oil did each state produce?',
];

/** Shown again when the visitor comes back to the page. */
const lastAnswer: Memory<{ question: string; answer: Answer } | undefined> = { current: undefined };

const unavailable = 'The assistant is unavailable. The dashboard and sources are still usable.';

/** Returns the answer, or the reason there is none in words for the visitor. */
async function ask(question: string): Promise<Answer | string> {
  try {
    const response = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    if (response.ok) return (await response.json()) as Answer;
    const { error } = (await response.json()) as { error?: unknown };
    return typeof error === 'string' ? error : unavailable;
  } catch {
    // No connection, or a page of the host in place of an answer. The browser's own message does not help.
    return unavailable;
  }
}

export function Assistant({ dataset }: PageProps) {
  const [busy, setBusy] = useState(false);
  /** An answer, or the reason there is none. */
  const [result, setResult] = useState<Answer | string | undefined>(lastAnswer.current?.answer);
  const focus = useFocusAfterRender();
  const resultPanel = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const submit = async (event: Event) => {
    event.preventDefault();
    const question = field.current?.value.trim();
    if (busy) return;
    if (!question) {
      field.current?.focus();
      return;
    }
    setBusy(true);
    setResult(undefined);
    const answer = await ask(question);
    // Kept even if the visitor has left the page.
    if (typeof answer === 'object') lastAnswer.current = { question, answer };
    focus(() => resultPanel.current);
    setResult(answer);
    setBusy(false);
  };
  const tryQuestion = (question: string) => {
    if (field.current) field.current.value = question;
    form.current?.requestSubmit();
  };

  return (
    <>
      <PageHeader
        label="Ask the evidence"
        title="Evidence assistant"
        summary="Compare production, find infrastructure, explore a business route or draft a briefing."
      />
      <div class="assistant-grid">
        <section class="card pad">
          <div class="card-head">
            <div>
              <h2>Ask a question</h2>
              <p>Answers are generated from the pilot’s public records and definitions.</p>
            </div>
            <span class="tag">{useIsReviewer() ? 'Reviewer' : 'Public data'}</span>
          </div>
          <form class="assistant-form" ref={form} onSubmit={submit}>
            <div class="field">
              <label for="question">Your question</label>
              <textarea
                id="question"
                ref={field}
                maxlength={420}
                required
                placeholder="How did oil production change in November?"
                defaultValue={lastAnswer.current?.question}
              />
            </div>
            <button type="submit" class="button primary" disabled={busy}>
              <Icon name="sparkle" />
              Ask
            </button>
          </form>
          <div
            class="assistant-result"
            id="answer"
            aria-live="polite"
            ref={resultPanel}
            tabIndex={-1}
          >
            {typeof result === 'object' ? (
              <AnswerView dataset={dataset} answer={result} onChoose={tryQuestion} />
            ) : busy ? (
              <p role="status" class="small">
                Checking the pilot’s evidence…
              </p>
            ) : (
              result
            )}
          </div>
        </section>
        <aside class="card pad">
          <h2>Try a question</h2>
          <div class="assistant-samples">
            {samples.map((sample) => (
              <button
                key={sample}
                disabled={busy}
                class="button"
                type="button"
                onClick={() => tryQuestion(sample)}
              >
                {sample}
              </button>
            ))}
          </div>
          <p class="caption">
            The assistant reads a verified snapshot. Check the dates and sources before using a
            figure. Data permissions apply on the server.
          </p>
        </aside>
      </div>
    </>
  );
}

/** Only a label. The server decides what a visitor may read. */
function useIsReviewer(): boolean {
  const [reviewer, setReviewer] = useState(false);
  useEffect(() => {
    fetchJson<{ role: string }>('/api/permissions').then(
      ({ role }) => setReviewer(role === 'reviewer'),
      () => {}, // The label stays as it is.
    );
  }, []);
  return reviewer;
}
