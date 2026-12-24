import type { ComponentChildren } from 'preact';

interface EmptyProps {
  /** What did not match: "No facility matches". */
  title: string;
  /** Why that may be. */
  children?: ComponentChildren;
  /** One way out: a LinkButton or a Button. */
  action?: ComponentChildren;
}

/** Stands where a list or a chart would be when there is nothing to put into it. */
export const Empty = ({ title, children, action }: EmptyProps) => (
  <div class="message-empty">
    <p class="message-title">{title}</p>
    {children && <div>{children}</div>}
    {action && <div>{action}</div>}
  </div>
);

interface WaitingProps {
  /** What is on its way: "Loading the map". */
  children: ComponentChildren;
  /** How high the finished part will be, so that nothing moves when it arrives. */
  height?: 'line' | 'block' | 'panel' | 'chart' | 'map';
  /** False when another element with role="status" says it. */
  live?: boolean;
}

export const Waiting = ({ children, height = 'block', live = true }: WaitingProps) => (
  <div
    class={height === 'block' ? 'message-waiting' : `message-waiting message-waiting-${height}`}
    role={live ? 'status' : undefined}
  >
    <p>{children}</p>
  </div>
);

interface FailedProps {
  /** What did not work: "The gas figures did not load." */
  title: string;
  /** What still works. */
  children?: ComponentChildren;
  /** A button that tries again. */
  retry?: ComponentChildren;
  /** False when the page was already written like this. Otherwise it is read out at once. */
  live?: boolean;
}

export const Failed = ({ title, children, retry, live = true }: FailedProps) => (
  <div role={live ? 'alert' : undefined}>
    <ProblemLine>{title}</ProblemLine>
    {(children || retry) && (
      <div class="message-failed-more">
        {children} {retry}
      </div>
    )}
  </div>
);

/** A sentence with the sign for a problem. The sign and the weight say it, not a colour. */
export const ProblemLine = ({ id, children }: { id?: string; children: ComponentChildren }) => (
  <p class="message-problem" id={id}>
    <svg viewBox="0 0 18 18" aria-hidden="true">
      <path d="M6 1h6l5 5v6l-5 5H6l-5-5V6Z" fill="none" stroke="currentColor" stroke-width="1.75" />
      <path d="M9 5v5M9 12v2" stroke="currentColor" stroke-width="2" />
    </svg>
    <span>{children}</span>
  </p>
);
