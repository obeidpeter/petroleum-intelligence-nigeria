// How the site asks to be cited: the publisher and its document first, then what it says, its
// address, and the day on which it was read.
import { formatDate } from './format.ts';

export interface CitedDocument {
  publisher: string;
  title: string;
  /** What is cited, as sentences: "Crude oil, November 2026: 1,533.19 kb/d, provisional". */
  statement?: string;
  url: string;
  /** YYYY-MM-DD. */
  readOn: string;
}

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

export const formatCitation = ({
  publisher,
  title,
  statement,
  url,
  readOn,
}: CitedDocument): string =>
  [
    sentence(`${publisher}, ${title}`),
    ...(statement ? [sentence(statement)] : []),
    // Without a full stop after the address, which some programs would take for a part of it.
    `${url} (read on ${formatDate(readOn)}).`,
  ].join(' ');
