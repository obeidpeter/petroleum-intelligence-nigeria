// How the site asks to be cited: the publisher and its document first, then what it says, its
// address, and the day on which it was read.
import { formatDate } from './format.ts';

export const siteName = 'Petroleum Intelligence Nigeria';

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

/** True for "Rainoil: Contact" and for "Wikidata", which begin with the name of the publisher. */
const namesPublisher = (title: string, publisher: string) =>
  title === publisher || [':', ','].some((sign) => title.startsWith(publisher + sign));

export const formatCitation = ({
  publisher,
  title,
  statement,
  url,
  readOn,
}: CitedDocument): string =>
  [
    sentence(namesPublisher(title, publisher) ? title : `${publisher}, ${title}`),
    ...(statement ? [sentence(statement)] : []),
    // Without a full stop after the address, which some programs would take for a part of it.
    `${url} (read on ${formatDate(readOn)}).`,
  ].join(' ');

/** The end of a citation: where the reader found the figures, and on which day (YYYY-MM-DD). */
export const shownHere = (openedOn: string): string =>
  `As shown by ${siteName}, opened on ${formatDate(openedOn)}.`;
