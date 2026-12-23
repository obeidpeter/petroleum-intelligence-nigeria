import { CopyButton } from '../button/button.tsx';

interface Props {
  /** Different for every citation on the page. */
  id: string;
  /** From formatCitation() in src/shared/citation.ts. */
  text: string;
  /** What is cited, when a page has several: "Copy the 2025 citation". */
  copyLabel?: string;
}

/** A finished citation to select, and a button that copies it. */
export const Citation = ({ id, text, copyLabel = 'Copy the citation' }: Props) => (
  <div class="citation">
    <p class="citation-text" id={id}>
      {text}
    </p>
    <CopyButton from={`#${id}`} said="Citation copied.">
      {copyLabel}
    </CopyButton>
  </div>
);
