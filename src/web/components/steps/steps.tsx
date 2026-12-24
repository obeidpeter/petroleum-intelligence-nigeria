import type { ComponentChildren } from 'preact';
import type { Amount as Money } from '../../../shared/costs.ts';
import { Amount, type NoAmount } from '../amount/amount.tsx';
import { Sources, type CitedSource } from '../source/source.tsx';

export interface StepFee {
  /** What the amount is for, when a step has several: "Application form". */
  label?: string;
  /** The amount, why there is none, or a link to the page that has the fees. */
  amount: Money | NoAmount | { elsewhere: ComponentChildren };
}

export interface Step {
  /** Links can lead to the step by it. */
  id: string;
  /** What it is called in the documents: "LPG plant licence". */
  title: ComponentChildren;
  /** Who grants or does it. */
  authority: ComponentChildren;
  /** What the documents require, in plain words. */
  text: ComponentChildren;
  /** For how long it holds: "One year, renewed each year." */
  validity?: ComponentChildren;
  fees: readonly StepFee[];
  sources: readonly CitedSource[];
  /** A LinkButton to where one applies. */
  action?: ComponentChildren;
}

/** The permits of a route, in order: who grants each, what it costs, and where that is written. */
export const Steps = ({ steps }: { steps: readonly Step[] }) => (
  <ol class="steps" role="list">
    {steps.map(({ id, title, authority, text, validity, fees, sources, action }) => (
      <li id={id} key={id}>
        <div>
          <h3>{title}</h3>
          <p class="steps-authority">{authority}</p>
          <div class="steps-text">{text}</div>
          {validity && (
            <p class="steps-note">
              <b>Validity.</b> {validity}
            </p>
          )}
          <p class="steps-note">
            {sources.length ? (
              <Sources sources={sources} />
            ) : (
              'No public source was found for this step.'
            )}
          </p>
        </div>
        <div class="steps-fee">
          {fees.map(({ label, amount }) => (
            <p key={label}>
              {typeof amount === 'object' && 'elsewhere' in amount ? (
                <span class="steps-elsewhere">{amount.elsewhere}</span>
              ) : (
                <Amount amount={amount} />
              )}
              {label && <small>{label}</small>}
            </p>
          ))}
          {action && <p class="steps-action">{action}</p>}
        </div>
      </li>
    ))}
  </ol>
);
