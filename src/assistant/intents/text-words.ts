// The words of a question and of a text, made comparable: the stem of each word, the other words
// that the texts use for it, and the words that say nothing about the subject.
import type { Token } from '../contract.ts';
import { figureWords, smallWords } from '../lexicon/words.ts';

const ending =
  /(?:ations?|itions?|ings?|ments?|ships?|isms?|ances?|ences?|ed|es|ion|ions|ers?|ors?|als?|ly|s|e|y|ies)$/;
/** Words that would fall together with another one. */
const stemmed = new Map([
  ['sharing', 'sharing'],
  ['product', 'products'],
  ['products', 'products'],
  ['competent', 'competent'],
  ['general', 'general'],
  ['generally', 'general'],
  ['generator', 'generator'],
  ['generators', 'generator'],
  // The fuel, and all that comes out of the ground.
  ['petroleum', 'petroleum'],
]);

/**
 * What a word has in common with its other forms: "convert" and "conversion", "vandalised" and
 * "vandalism". Only for comparing, because it takes some words for one that are not.
 */
export function stemOf(word: string): string {
  let stem =
    stemmed.get(word) ??
    /^(appl|suppl|repl)[iy]|^(pa)(?:y|id)(?:s|ing|ment|ments|able)?$/.exec(word)?.slice(1).join('');
  if (stem === undefined) {
    const short = word.length > 4 ? word.replace(ending, '') : word.replace(/s$/, '');
    const root = short.replace(/(?<=...)e$/, '').replace(/(?<=..)([^aeiou])\1$/, '$1');
    stem = (root.length > 2 ? root : word).slice(0, 6);
    stemmed.set(word, stem);
  }
  return stem;
}

export const splitWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replaceAll('’', "'")
    // "Order No. 9" denies nothing, and "as well" is no well.
    .replace(/'s\b|\bno\. (?=\d)|\bas well\b|(?<=\d),(?=\d)/g, '')
    .replaceAll('%', ' percent ')
    .match(/[a-z]+(?:-[a-z]+\d*)?|\d[\d,.]*\d|\d/g)
    ?.flatMap((word) => (word.includes('-') ? [...word.split('-'), word] : [word])) ?? [];

export const stemsOf = (text: string): Set<string> => new Set(splitWords(text).map(stemOf));

/**
 * What the texts say for a word that people use. Each entry is one word and then the ways to say
 * it. A way of several words, joined by a plus, needs all of them.
 */
const otherWords = `
nuprc commission
nmdpra authority
pia act petroleum+industry
ppl prospecting+licence
pel exploration+licence
pml mining+lease
oml old+lease oil+mining
opl old+licence oil+prospecting
mdgif gas+infrastructure+fund
own share hold belong
shareholder share hold foreign
hold held
ownership own seller
shareholding share+held
stake interest share
last duration valid year
valid end last
expire end
lapse end valid
begin began effect
start began begin effect
open began opened close closes
sell sale transfer supply
buy transfer share acquire bid
transfer assign
give grant award issue recommend
get grant award
cancel revoke withdraw cancelling
taken revoke
revoke withdraw
lose revoke lost
approval consent approve permission
permission consent approval
decide decision answer
answer decide decision
reply answer decide decision
fine penalty penalise
penalty fine penalise
punishment penalty offence fine
illegal offence
legal licence offence
crime offence
allow permit exemption
village community
community host
vandalise vandalism sabotage damage
destroy damage vandalism
money fund contribution account
pay tax charge apply
currency dollars naira
bonus offer
foreign abroad
together consortium one+company
company holder operator settlor applicant lessee
bid apply application
winner winning bidder offer
won winning
contain parts include
include contain part left leave cover
minimum least between
maximum most between
highest upper
upper highest
announce announced named notify
register registration application
submit send apply
send submit
supply deliver
move carry carried transport
enter entry
entering entry
pipeline facilities
document certificate
file return filed
favour consideration first
complain complaint
clean clean-up cleanup
notice remedy days
kept escrow held stays
late unpaid
over passed replaces took
replace passed replaces
change amended modify
modify change
built build construct later
consultant agent
behalf agent
convert divide
cost fee bonus price
stock reserve demand
no not
not no refuse
without no not
never no not
seismic survey
told notify named
government minister
office authority commission regulator
regulator commission authority
grant approve
control regulate regulated market
work functions duties regulates
duty functions
purpose aims invests
serve term
crude oil
oil petroleum
diesel petroleum+products
petrol petroleum+products
kerosene petroleum+products products
domestic nigeria
local nigerian
marketer market sellers
kitchen cooking
stand short
short less
bidder applicant
platform facilities
farmland land
ground land
keep kept escrow held provides
secret confidential
floor minimum
basin area
appeal review
challenge review
reject refuse
silent answer reply communicate silence
quiet answer reply communicate silence
cheat complaint
failure technical
equipment technical
foreigner nigerians foreign
expatriate nigerians foreign
depend spent
develop commercial
behaviour conduct
fix remedy
licensee holder
`;
export const otherStems = new Map(
  otherWords.match(/\S.*/g)!.map((line) => {
    const [word = '', ...ways] = line.split(' ');
    return [stemOf(word), ways.map((way) => way.split('+').map(stemOf))] as const;
  }),
);

/** Words that only carry a question. They are neither looked for nor missed. */
const chatter = new Set(
  (
    'who whom whose brother sister friend wife husband son ask asks asked asking why when where how long soon often many much suppose supposed like likes want wants ' +
    'need needs know tell explain describe say says said else people person someone somebody anybody anyone ' +
    'thing things way really still go goes going gone get gets got make makes made take takes use used ' +
    'happen happens happened mean means meaning definition define called call kind type sort part please abeg ' +
    'under per if yes now today currently current must every each different difference percentage ' +
    'between same versus compare inside count counts look put let set sets another other others ' +
    'by out into off up about left within before after during until while because than too very already yet ever again away far ahead advance based new big large size automatically actually usually soon exact next show list rate rates due deadline deadlines date dates day days time times will would'
  ).split(' '),
);

/** "How", "long", "must": a word that asks, or that joins others. */
export const isChatter = ({ text }: Pick<Token, 'text'>): boolean => chatter.has(text);

/**
 * Words of asking, which a question about any list or table may have. "Much", "amount" and
 * "volume" are missing: they ask for a figure that a list does not have.
 */
export const isAsking = (text: string): boolean =>
  (smallWords.has(text) && !figureWords.has(text) && text !== 'much') ||
  /^(numbers?|details|information|whats|how|give|show|list|tell|get|total|count|every|by|up|under|currently|current|now|today|see|when|both|either)$/.test(
    text,
  );

export const denying = new Set(['no', 'not', 'without', 'never']);

/** Whether a word says what the question is about, and not only how it is put. */
export const saysSomething = ({ text }: Pick<Token, 'text'>): boolean =>
  denying.has(text) || (!smallWords.has(text) && !chatter.has(text));
