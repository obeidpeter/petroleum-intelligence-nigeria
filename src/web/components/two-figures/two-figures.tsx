import type { ComponentChildren } from 'preact';

/** Stands before a figure for which there is a second official one. */
export const TwoFiguresMark = () => (
  <span class="two-figures-mark">
    <svg viewBox="0 0 10 10" aria-hidden="true">
      <path d="M0 3H10M0 7H10M7.5 0L2.5 10" />
    </svg>
    <span class="sr">two official figures: </span>
  </span>
);

interface CellProps {
  /** The figure that the site follows. */
  children: ComponentChildren;
  /** The second one, with its source: "7.9% in the annual report". */
  other: ComponentChildren;
}

/** Both figures in one cell of a table. */
export const TwoFiguresCell = ({ children, other }: CellProps) => (
  <>
    <span class="nowrap">
      <TwoFiguresMark />
      {children}
    </span>
    <small class="two-figures-other">{other}</small>
  </>
);

interface OfficialFigure {
  /** With its unit: "238,111.11 MMSCF". */
  value: string;
  /** Links to where it is printed. */
  source: ComponentChildren;
}

interface NoticeProps {
  /** What both figures are about: "gas flared in 2025". */
  of: string;
  /** The figure that the site follows, first. */
  figures: readonly [followed: OfficialFigure, ...others: OfficialFigure[]];
  /** Why the site follows it, and whether a publisher says which one is final. */
  children: ComponentChildren;
}

/** Two publications of a regulator that do not agree. Both are shown, and which one the site uses. */
export const TwoFiguresNotice = ({ of, figures, children }: NoticeProps) => (
  <div class="notice two-figures">
    <p>
      <b>Two official figures for {of}</b>
    </p>
    <ul role="list">
      {figures.map(({ value, source }, index) => (
        <li key={value}>
          <b>{value}</b> <span>{source}</span>
          {index === 0 && <span>, used on this site</span>}
        </li>
      ))}
    </ul>
    <p>{children}</p>
  </div>
);
