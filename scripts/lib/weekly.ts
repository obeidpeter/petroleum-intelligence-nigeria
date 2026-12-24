// Joins the results of the weekly commands into one text for the maintainer: what to do first, what
// changed since the last time, and the rest. docs/operations.md explains it.
import type { Entity } from '../../src/shared/types.ts';
import { addDays } from '../../src/shared/freshness.ts';
import { formatDate } from '../../src/shared/format.ts';
import type { DataFiles } from '../../src/data/validate.ts';
import { isOfRelease, type LinkResult } from './check-links.ts';
import type { FileOutcome, ReleaseCheck } from './check-releases.ts';
import type { Due, DueFile } from './due.ts';
import { allDue, cutList, describeMeasures, describeWait, nameFile } from './due-report.ts';
import { code, link, plain } from './markdown.ts';
import { compareStates, type Item, type Settled, type State } from './weekly-state.ts';

/** What each command gave. A part is absent when its command did not finish. */
export interface Results {
  due?: Due;
  links?: { results: LinkResult[] };
  releases?: ReleaseCheck;
}

export interface WeeklyOptions {
  today: string;
  /** data/, for what somebody already wrote down about a link. */
  files: DataFiles;
  /** Files in data/ that are not JSON. */
  unreadable?: string[] | undefined;
  previous?: State | undefined;
  /** The address of the project, such as https://github.com/owner/project. */
  project?: string | undefined;
  /** The address of this run. */
  run?: string | undefined;
  /** The day of the last push to the project. */
  pushedOn?: string | undefined;
}

export interface Weekly {
  text: string;
  /** For the next time. */
  state: State;
  needsPerson: boolean;
}

/** A link without a usable answer is worth a look after this many days, as sites have bad days. */
const patience = 14;
/** GitHub switches the schedule off after this many days without activity in the project. */
const quietDays = 60;
/** The text warns this many days before, and that comes first in the last days. */
const quietNotice = 21;
const quietUrgent = 7;
/** An issue holds 65,536 characters, and the packed state takes up to 20,000 of them. */
export const longestText = 44_000;
/** The tasks, those of one kind and the folded lists are cut to these lengths. */
const mostTasks = 10;
const mostOfKind = 4;
const foldSizes = [25, 10, 3, 0];

const partNames: Record<keyof Results, string> = {
  due: 'list of what is due',
  links: 'check of the links',
  releases: 'check of the publishers’ files',
};

export function composeWeekly(results: Results, options: WeeklyOptions): Weekly {
  const { today, previous, project, run, pushedOn } = options;
  const missing = (Object.keys(partNames) as (keyof Results)[]).filter((part) => !results[part]);
  const items = [
    ...itemsOfDue(results.due),
    ...itemsOfReleases(results.releases, options.files),
    ...itemsOfLinks(results.links?.results),
  ];
  const { state, changes } = compareStates(items, previous, { today, missing });
  const doc = (path: string, label = path) =>
    project ? link(`${project}/blob/main/${path}`, label) : code(path);

  const end = pushedOn ? warnOfEnd(pushedOn, today, doc) : undefined;
  const kinds = [
    ...faultsOf(options, missing),
    ...(end?.isUrgent ? [end.kind] : []),
    ...tasksOf(results, state, options, doc),
    ...(end && !end.isUrgent ? [end.kind] : []),
  ].filter(({ lines }) => lines.length);
  const needsPerson = kinds.length > 0;
  const toText = (mostInFold: number) =>
    [
      `Looked at on ${formatWeekday(today)}${run ? ` (${link(run, 'run')})` : ''}.`,
      '## What to do first',
      ...(needsPerson ? listTasks(kinds) : ['Nothing needs a person this week.']),
      previous ? `## What has changed since ${formatDate(previous.on)}` : '## What has changed',
      describeChanges(changes, previous),
      ...foldsOf(results, mostInFold, doc),
      `This text is written anew every Monday. When the date at the top is more than eight days old, the weekly look has stopped. ${doc('docs/operations.md')} says what to do then, and what each part means.`,
    ].join('\n\n');
  const texts = foldSizes.map(toText);
  const text = texts.find(({ length }) => length < longestText) ?? texts.at(-1);
  return { text: `${text}\n`, state, needsPerson };
}

const formatWeekday = (date: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date));

/** Tasks that are alike, the most urgent first. */
interface Kind {
  lines: string[];
  /** Follows the number of the lines that are left out: "files are late". */
  more?: string;
}

/**
 * Every kind gets one line before any gets a second one, so that many late files do not hide a
 * legal date. They are then shown kind by kind.
 */
function listTasks(kinds: Kind[]): string[] {
  const shown = kinds.map(() => 0);
  const sum = () => shown.reduce((total, count) => total + count, 0);
  for (let round = 1; round <= mostOfKind; round++)
    for (const [index, { lines }] of kinds.entries())
      if (sum() < mostTasks && lines.length >= round) shown[index] = round;

  const tasks = kinds.flatMap(({ lines, more = 'of the same kind' }, index) => {
    const most = shown[index] ?? 0;
    const rest = lines.length - most;
    return lines
      .slice(0, most)
      .map((line, place) =>
        rest && place === most - 1 ? `${line} **${rest} more ${more}**, in the lists below.` : line,
      );
  });
  const hidden = kinds.filter((_, index) => !shown[index]).flatMap(({ lines }) => lines).length;
  return [
    tasks.map((task, index) => `${index + 1}. ${task}`).join('\n'),
    ...(hidden ? [`And ${hidden} more, in the lists below.`] : []),
  ];
}

const bullets = (lines: string[]): string => lines.map((line) => `- ${line}`).join('\n');

/** An address is shown as code, because GitHub would make a link of it. */
const show = (label: string): string => (/^https?:/.test(label) ? code(label) : plain(label));

/** "A, B and 3 more" */
function some(names: string[], most = 3): string {
  const rest = names.length - most;
  return `${names.slice(0, most).map(show).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`;
}

const count = (list: readonly unknown[], one: string, many = `${one}s`): string =>
  `${list.length} ${list.length === 1 ? one : many}`;

// ---------- What is compared with the last time ----------

function itemsOfDue(due: Due | undefined): Item[] {
  if (!due) return [];
  const part = 'due' as const;
  const number = (what: string, list: unknown[]) => ({
    part,
    key: `number ${what}`,
    label: `The number of ${what}`,
    status: `is ${list.length}`,
  });
  return [
    ...[...due.figures, ...due.waiting].map((file) => ({
      part,
      key: `figures ${file.id} ${file.title} ${file.period ?? ''}${file.isLoaded ? ' tables' : ''}`,
      label: nameFile(file),
      status: `is ${file.state}`,
    })),
    ...due.dates.map(({ id, title, state, date }) => ({
      part,
      key: `date ${id} ${date}`,
      label: `${title}, ${formatDate(date)}`,
      status: state === 'passed' ? 'has passed' : 'is not confirmed',
    })),
    number('map records to review', due.map),
    number('texts and fee tables to review', due.pages),
    number('sources to check', due.sources),
  ];
}

function itemsOfReleases(releases: ReleaseCheck | undefined, files: DataFiles): Item[] {
  if (!releases) return [];
  const titles = new Map(
    entries<Entity.Release>(files, 'releases/').map(([, { id, title }]) => [id, title]),
  );
  const words: Partial<Record<FileOutcome, string>> = {
    changed: 'has changed',
    'perhaps changed': 'may have changed',
    gone: 'is gone',
    unclear: 'gave no usable answer',
  };
  return [
    ...releases.files.flatMap(({ release, outcome }) => {
      const status = words[outcome];
      if (!status) return [];
      return [
        {
          part: 'releases' as const,
          key: `release ${release}`,
          label: titles.get(release) ?? release,
          status,
          ...(outcome === 'unclear' && { isQuiet: true as const }),
        },
      ];
    }),
    ...releases.pages.flatMap(({ next }) =>
      next.slice(0, 20).map(({ url }) => ({
        part: 'releases' as const,
        key: `next ${url.slice(0, 300)}`,
        label: url.slice(0, 300),
        status: 'may be new',
      })),
    ),
  ];
}

const itemsOfLinks = (results: LinkResult[] | undefined): Item[] =>
  (results ?? []).flatMap((result) => {
    const { url, outcome } = result;
    if (isOfRelease(result) || outcome === 'ok' || outcome === 'not checked') return [];
    const own = { part: 'links' as const, key: `link ${url}`, label: url };
    return outcome === 'dead'
      ? [{ ...own, status: 'is dead' }]
      : [{ ...own, status: 'gave no usable answer', isQuiet: true as const }];
  });

/** "dead" for what is dead no longer. */
const past = (status: string): string => plain(status.replace(/^is /, ''));

function describeChanges(
  changes: ReturnType<typeof compareStates>['changes'],
  previous: State | undefined,
): string {
  if (!previous) return 'There is no earlier text to compare with.';
  const { added, moved, settled } = changes;
  const isLoud = ({ isQuiet }: { isQuiet?: true }) => !isQuiet;
  const quiet = (list: Settled[], what: string) => {
    const names = list.filter(({ isQuiet }) => isQuiet).map(({ label }) => label);
    return names.length ? [`${count(names, 'address', 'addresses')} ${what}: ${some(names)}.`] : [];
  };
  const lines = [
    ...cutList(
      added.filter(isLoud),
      ({ label, status }) => `New: ${show(label)} ${plain(status)}.`,
    ),
    ...cutList(
      moved,
      ({ label, status, before }) => `${show(label)} ${plain(status)}, until now: ${past(before)}.`,
    ),
    ...cutList(
      settled.filter(isLoud),
      ({ label, status }) => `No longer on the list: ${show(label)} (${past(status)}).`,
    ),
    ...quiet(added, 'gave no usable answer and did last time'),
    ...quiet(settled, 'answered again or left the data'),
  ];
  return lines.length ? bullets(lines) : 'Nothing.';
}

// ---------- What to do ----------

type Doc = (path: string, label?: string) => string;

/** What went wrong with the look itself. */
function faultsOf(
  { unreadable = [], run }: WeeklyOptions,
  missing: readonly (keyof Results)[],
): Kind[] {
  const names = missing.map((part) => `the ${partNames[part]}`).join(' and ');
  return [
    {
      lines: unreadable.map(
        (path) =>
          `**${code(path)} cannot be read.** Until it is corrected, nothing can be checked, built or published. ${code('npm run validate')} says what is wrong with it.`,
      ),
      more: 'files cannot be read',
    },
    {
      lines: names
        ? [
            `**${names.replace(/^t/, 'T')} did not finish.** ${run ? link(run, 'The run') : 'The run'} says why.`,
          ]
        : [],
    },
  ];
}

/** Every kind of task, the most urgent first. */
function tasksOf(
  { due, links, releases }: Results,
  state: State,
  { today, files: data }: WeeklyOptions,
  doc: Doc,
): Kind[] {
  const figures = (state: string): Kind => ({
    lines:
      due?.figures
        .filter((file) => file.state === state)
        .map((file) => describeLoading(file, doc)) ?? [],
    more: `files are ${state}`,
  });
  const ofOutcome = (wanted: FileOutcome) =>
    releases?.files.filter(({ outcome, isNoted }) => outcome === wanted && !isNoted) ?? [];
  const next =
    releases?.pages.flatMap((page) => page.next.map(({ url }) => ({ url, page: page.url }))) ?? [];
  const { dead, silent } = linksToOpen(links?.results ?? [], data, state, today);
  const dates = (wanted: string) => due?.dates.filter(({ state }) => state === wanted) ?? [];
  const map = (wanted: string) => due?.map.filter(({ state }) => state === wanted) ?? [];
  /** One line for a whole list, and none for an empty one. */
  const line = <Entry>(list: Entry[], text: (list: Entry[]) => string): Kind => ({
    lines: list.length ? [text(list)] : [],
  });
  const titles = (list: { title: string }[]) => some(list.map(({ title }) => title));
  const names = (list: { name: string }[]) => some(list.map(({ name }) => name));
  const urls = (list: { url: string }[]) => some(list.map(({ url }) => url));
  const records = (list: { release: string }[]) => some(list.map(({ release }) => release));
  const are = (list: unknown[]) => (list.length === 1 ? 'is' : 'are');

  return [
    figures('late'),
    line(
      dates('passed'),
      (list) =>
        `**${count(list, 'date')} of the calendar ${list.length === 1 ? 'has' : 'have'} passed:** ${titles(list)}. Enter the next date, or delete the file.`,
    ),
    line(
      dates('unconfirmed'),
      (list) =>
        `**${count(list, 'date')} within 60 days ${are(list)} not confirmed:** ${titles(list)}. Look whether the date is announced.`,
    ),
    {
      lines: ofOutcome('changed').map(
        ({ release, url }) =>
          `**A publisher changed the file of ${code(release)}.** Download ${link(url, 'it')} and compare it with ${code('npm run ingest')}. When no figure differs, write its new checksum, size and day into the record.`,
      ),
      more: 'files have changed',
    },
    line(
      ofOutcome('perhaps changed'),
      (list) =>
        `**${count(list, 'file')} of the publishers may have changed:** ${records(list)}. The size is another one, but the check could not load so much. Download and compare as for a changed file.`,
    ),
    line(
      next,
      (list) =>
        `**${count(list, 'file')} may be new:** ${urls(list)}. Open ${link(list[0]?.page ?? '', 'the page')} and load what is the next file of a dataset.`,
    ),
    line(
      dead,
      (list) =>
        `**${count(list, 'link')} ${are(list)} dead:** ${urls(list)}. Find the new address or another source.`,
    ),
    line(
      ofOutcome('gone'),
      (list) =>
        `**${count(list, 'file')} of the publishers ${are(list)} gone:** ${records(list)}. Correct the address in the record, or write into its notes that the publisher removed the file.`,
    ),
    figures('due'),
    line(
      silent,
      (list) =>
        `**${count(list, 'link')} gave no usable answer for two weeks or more:** ${urls(list)}. Open them in a browser, and write down the result and the day.`,
    ),
    line(
      map('overdue'),
      (list) =>
        `**${count(list, 'map record')} ${are(list)} past the review date:** ${names(list)}.`,
    ),
    line(
      map('soon'),
      (list) => `**${count(list, 'map record')} to review within a month:** ${names(list)}.`,
    ),
    line(
      due?.pages ?? [],
      (list) =>
        `**${count(list, 'text or fee table', 'texts and fee tables')} last reviewed more than six months ago:** ${titles(list)}. Take a few each week.`,
    ),
    line(
      due?.sources ?? [],
      (list) =>
        `**${count(list, 'source')} last checked more than six months ago:** ${titles(list)}. Take a few each week, the most used ones first.`,
    ),
  ];
}

function describeLoading(file: DueFile, doc: Doc): string {
  const { title, state, hasNoDay, isLoaded, lookedOn, measures, file: source } = file;
  const wait = describeWait(file);
  if (isLoaded)
    return `**${plain(title)}, tables left behind:** ${wait}: ${plain(describeMeasures(file))}. There is nothing to download. Load the files of all years together: ${describeCommand(file, doc)}`;
  // A yearly report can have a successor under another record, and then this one waits in vain.
  const canEnd = measures.every(({ kind }) => kind === 'table');
  const news = state === 'late' ? 'is late' : hasNoDay ? 'may be out' : 'is due';
  return [
    `**${plain(title)} ${news}:** ${wait}; somebody last looked on ${formatDate(lookedOn)}.`,
    `Look on ${describePage(file, 'its page')}.`,
    `If it is there: ${describeCommand(file, doc)}`,
    `If not: set ${code('checkedOn')} in ${code(source)} to today${canEnd ? `, or ${code('"ended": true')} when no more will come` : ''}.`,
  ].join(' ');
}

const describePage = ({ page, byHand }: DueFile, label: string): string =>
  `${link(page, label)}${byHand ? ' (only a person may open and download it)' : ''}`;

/** What to type, and the page that says with which files. */
function describeCommand({ command, guide }: DueFile, doc: Doc): string {
  const page = guide && doc(guide);
  if (!command) return page ? `do what ${page} says.` : '';
  return `${code(command, 1000)}, with the names of your files.${page ? ` ${page} says which ones.` : ''}`;
}

/** GitHub counts from the last activity in the project, and the last push is what can be read. */
function warnOfEnd(
  pushedOn: string,
  today: string,
  doc: Doc,
): { kind: Kind; isUrgent: boolean } | undefined {
  const end = addDays(pushedOn, quietDays);
  if (addDays(today, quietNotice) < end) return undefined;
  const when =
    today < end
      ? `stops this weekly look around ${formatDate(end)}** unless something is pushed to the project before.`
      : 'may stop this weekly look at any time,** because nothing was pushed to the project for 60 days. Push something.';
  return {
    isUrgent: addDays(today, quietUrgent) >= end,
    kind: {
      lines: [`**GitHub ${when} ${doc('docs/operations.md')} says how to switch it on again.`],
    },
  };
}

/** The links that nobody has written anything down about since the trouble began. */
function linksToOpen(results: LinkResult[], files: DataFiles, state: State, today: string) {
  const sources = new Map(
    entries<Entity.Source>(files, 'sources/').map(([path, source]) => [`${path} url`, source.link]),
  );
  const isNews = ({ url, usedBy, outcome }: LinkResult) => {
    const since = state.items.find(({ key }) => key === `link ${url}`)?.since ?? today;
    // Only the main address of a source has a place for the result of a check.
    const record = usedBy.map((place) => sources.get(place)).find(Boolean);
    if (!record) return outcome === 'dead';
    if (outcome === 'unreachable' && addDays(since, patience) > today) return false;
    const { status, checkedOn } = record;
    return status !== outcome && (checkedOn < since || (checkedOn === since && since === today));
  };
  const open = results.filter((result) => !isOfRelease(result) && isNews(result));
  return {
    dead: open.filter(({ outcome }) => outcome === 'dead'),
    silent: open.filter(({ outcome }) => outcome === 'unreachable'),
  };
}

const entries = <Entry>(files: DataFiles, folder: string) =>
  Object.entries(files).filter(([path]) => path.startsWith(folder)) as [string, Entry][];

// ---------- The rest ----------

function foldsOf({ due, links, releases }: Results, most: number, doc: Doc): string[] {
  const fold = (title: string, lines: string[], command: string) => {
    if (!lines.length) return [];
    const rest = lines.length - most;
    const shown = lines.slice(0, most);
    if (rest > 0) shown.push(`${most ? `and ${rest} more; ` : ''}${code(command)} lists all`);
    return [
      `<details><summary>${title} (${lines.length})</summary>\n\n${bullets(shown)}\n\n</details>`,
    ];
  };
  const file = (path: string) => code(path);
  const ofLinks = links?.results.filter((result) => !isOfRelease(result)) ?? [];
  const linkLines = (outcome: LinkResult['outcome']) =>
    ofLinks
      .filter((result) => result.outcome === outcome)
      .map(
        ({ url, reason, usedBy }) =>
          `<${url}>: ${plain(reason ?? '')}, in ${usedBy.slice(0, 2).map(file).join(', ')}${usedBy.length > 2 ? ` and ${usedBy.length - 2} more` : ''}`,
      );
  const seen = releases?.files.filter(({ outcome }) => outcome !== 'not looked at') ?? [];
  const skipped = [...(releases?.files ?? []), ...(releases?.pages ?? [])].filter(
    ({ outcome }) => outcome === 'not looked at',
  );
  const pages = releases?.pages.filter(({ outcome }) => outcome !== 'not looked at') ?? [];
  const releaseCommand = 'npm run check:releases';
  return [
    ...fold(
      'Figures to load',
      due?.figures.map(
        (item) => `${describeLoading(item, doc)} It brings ${plain(describeMeasures(item, 12))}.`,
      ) ?? [],
      allDue,
    ),
    ...fold(
      'Figures that were not there yet when somebody looked in the last two weeks',
      due?.waiting.map(
        (item) =>
          `${plain(item.title)}: ${describeWait(item)}. Somebody looked on ${formatDate(item.lookedOn)}. It will come out ${describePage(item, 'here')}.`,
      ) ?? [],
      allDue,
    ),
    ...fold(
      'Dates to settle',
      due?.dates.map(
        ({ date, title, state, url, file: path }) =>
          `${date}: ${plain(title)}, ${state}. ${url ? link(url, 'Source') : ''} ${file(path)}`,
      ) ?? [],
      allDue,
    ),
    ...fold('Dead links', linkLines('dead'), 'npm run check:links'),
    ...fold('Links without a usable answer', linkLines('unreachable'), 'npm run check:links'),
    ...fold(
      'Links on sites that ask automated tools to stay out, for a person to open',
      hostsOf(ofLinks.filter(({ outcome }) => outcome === 'not checked')),
      'npm run check:links',
    ),
    ...fold(
      'Files of the publishers',
      seen.map(
        ({ release, outcome, reason, found }) =>
          `${code(release)} ${outcome}: ${plain(reason)}${outcome === 'changed' && found ? `, now ${found.bytes} bytes with the checksum ${code(found.sha256)}` : ''}`,
      ),
      releaseCommand,
    ),
    ...fold(
      'Pages that list the files',
      pages.map(({ url, reason }) => `<${url}>: ${plain(reason)}`),
      releaseCommand,
    ),
    ...fold(
      'Files and pages that were not looked at',
      skipped.map(({ url, reason }) => `<${url}>: ${plain(reason)}`),
      releaseCommand,
    ),
    ...fold(
      'Map records to review',
      due?.map.map(
        ({ name, reviewBy, file: path }) => `${reviewBy}: ${plain(name)}, ${file(path)}`,
      ) ?? [],
      allDue,
    ),
    ...fold(
      'Texts and fee tables to review',
      due?.pages.map(
        ({ kind, title, reviewedOn, file: path }) =>
          `${reviewedOn}: ${plain(title)} (${kind}), ${file(path)}`,
      ) ?? [],
      allDue,
    ),
    ...fold(
      'Sources to check, the most used ones first',
      due?.sources.map(
        ({ title, checkedOn, uses, url, byHand }) =>
          `${checkedOn}: ${link(url, title)}, used by ${uses}${byHand ? ', closed to automated tools' : ''}`,
      ) ?? [],
      allDue,
    ),
  ];
}

/** "www.nuprc.gov.ng: 32 addresses" */
function hostsOf(results: LinkResult[]): string[] {
  const hosts = results.map(({ url }) => new URL(url).hostname);
  return [...new Set(hosts)].map((host) => {
    const count = hosts.filter((other) => other === host).length;
    return `${code(host)}: ${count} ${count === 1 ? 'address' : 'addresses'}`;
  });
}
