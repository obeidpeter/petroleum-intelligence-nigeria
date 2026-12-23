// Joins the results of the weekly commands into one text for the maintainer: what to do first, what
// changed since the last time, and the rest. docs/operations.md explains it.
import type { Entity } from '../../src/shared/types.ts';
import { addDays } from '../../src/shared/freshness.ts';
import { formatDate } from '../../src/shared/format.ts';
import { formatPeriod } from '../../src/shared/periods.ts';
import type { DataFiles } from '../../src/data/validate.ts';
import type { LinkResult } from './check-links.ts';
import type { ReleaseCheck } from './check-releases.ts';
import type { Due, DueFile } from './due.ts';
import { cutList, describeMeasures, describeWait } from './due-report.ts';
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
/** The text warns this many days before. */
const quietNotice = 21;
/** An issue holds 65,536 characters, and the packed state takes up to 20,000 of them. */
export const longestText = 44_000;
/** The tasks and the folded lists are cut to these lengths. */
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

  const tasks = [
    ...missing.map(
      (part) =>
        `**The ${partNames[part]} did not finish.** ${run ? link(run, 'The run') : 'The run'} says why.`,
    ),
    ...(pushedOn ? warnOfEnd(pushedOn, today, doc) : []),
    ...tasksOf(results, state, options, doc),
  ];
  const needsPerson = tasks.length > 0;
  const toText = (mostInFold: number) =>
    [
      `Looked at on ${formatWeekday(today)}${run ? ` (${link(run, 'run')})` : ''}.`,
      '## What to do first',
      ...(needsPerson ? listTasks(tasks) : ['Nothing needs a person this week.']),
      previous ? `## What has changed since ${formatDate(previous.on)}` : '## What has changed',
      describeChanges(changes, previous),
      ...foldsOf(results, mostInFold),
      `This text is written anew every Monday. When the date at the top is more than eight days old, the weekly look has stopped. ${doc('docs/operations.md')} says what to do then, and what each part means.`,
    ].join('\n\n');
  const texts = foldSizes.map(toText);
  const text = texts.find(({ length }) => length < longestText) ?? texts.at(-1);
  return { text: `${text}\n`, state, needsPerson };
}

const formatWeekday = (date: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date));

function listTasks(tasks: string[]): string[] {
  const rest = tasks.length - mostTasks;
  return [
    tasks
      .slice(0, mostTasks)
      .map((task, index) => `${index + 1}. ${task}`)
      .join('\n'),
    ...(rest > 0 ? [`And ${rest} more, in the lists below.`] : []),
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
    ...due.figures.map(({ id, title, state, period, isLoaded }) => ({
      part,
      key: `figures ${id} ${title} ${period ?? ''}${isLoaded ? ' tables' : ''}`,
      label: period ? `${title}, ${formatPeriod(period)}` : title,
      status: `is ${state}`,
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
  const words = { changed: 'has changed', gone: 'is gone', unclear: 'gave no usable answer' };
  return [
    ...releases.files.flatMap(({ release, outcome }) =>
      outcome === 'same' || outcome === 'not looked at'
        ? []
        : [
            {
              part: 'releases' as const,
              key: `release ${release}`,
              label: titles.get(release) ?? release,
              status: words[outcome],
              ...(outcome === 'unclear' && { isQuiet: true as const }),
            },
          ],
    ),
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

/** An address that only a release names is looked at with the publishers' files. */
const isOfRelease = ({ usedBy }: LinkResult): boolean =>
  usedBy.every((place) => place.startsWith('releases/'));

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

function tasksOf(
  { due, links, releases }: Results,
  state: State,
  { today, files: data }: WeeklyOptions,
  doc: Doc,
): string[] {
  /** One line for each, and one for the rest, so that the other tasks are seen too. */
  const each = <Entry>(list: Entry[], text: (entry: Entry) => string, what: string) => {
    const rest = list.length - mostOfKind;
    const more = rest > 0 ? [`**${rest} more ${what}**, in the lists below.`] : [];
    return [...list.slice(0, mostOfKind).map(text), ...more];
  };
  const files = (state: string) =>
    each(
      due?.figures.filter((file) => file.state === state) ?? [],
      (file) => describeLoading(file, doc),
      `files are ${state}`,
    );
  const changed = releases?.files.filter(({ outcome }) => outcome === 'changed') ?? [];
  const gone =
    releases?.files.filter(({ outcome, isNoted }) => outcome === 'gone' && !isNoted) ?? [];
  const next =
    releases?.pages.flatMap((page) => page.next.map(({ url }) => ({ url, page: page.url }))) ?? [];
  const { dead, silent } = linksToOpen(links?.results ?? [], data, state, today);
  const dates = (wanted: string) => due?.dates.filter(({ state }) => state === wanted) ?? [];
  const map = (wanted: string) => due?.map.filter(({ state }) => state === wanted) ?? [];
  /** One line for a whole list, and none for an empty one. */
  const line = <Entry>(list: Entry[], text: (list: Entry[]) => string) =>
    list.length ? [text(list)] : [];
  const titles = (list: { title: string }[]) => some(list.map(({ title }) => title));
  const names = (list: { name: string }[]) => some(list.map(({ name }) => name));
  const urls = (list: { url: string }[]) => some(list.map(({ url }) => url));
  const are = (list: unknown[]) => (list.length === 1 ? 'is' : 'are');

  return [
    ...files('late'),
    ...each(
      changed,
      ({ release, url }) =>
        `**A publisher changed the file of ${code(release)}.** Download ${link(url, 'it')} and compare it with ${code('npm run ingest')}. When no figure differs, write its new checksum, size and day into the record.`,
      'files have changed',
    ),
    ...line(
      next,
      (list) =>
        `**${count(list, 'file')} may be new:** ${urls(list)}. Open ${link(list[0]?.page ?? '', 'the page')} and load what is the next file of a dataset.`,
    ),
    ...line(
      dead,
      (list) =>
        `**${count(list, 'link')} ${are(list)} dead:** ${urls(list)}. Find the new address or another source.`,
    ),
    ...line(
      gone,
      (list) =>
        `**${count(list, 'file')} of the publishers ${are(list)} gone:** ${some(list.map(({ release }) => release))}. Correct the address in the record, or write into its notes that the publisher removed the file.`,
    ),
    ...files('due'),
    ...line(
      dates('passed'),
      (list) =>
        `**${count(list, 'date')} of the calendar ${list.length === 1 ? 'has' : 'have'} passed:** ${titles(list)}. Enter the next date, or delete the file.`,
    ),
    ...line(
      dates('unconfirmed'),
      (list) =>
        `**${count(list, 'date')} within 60 days ${are(list)} not confirmed:** ${titles(list)}. Look whether the date is announced.`,
    ),
    ...line(
      silent,
      (list) =>
        `**${count(list, 'link')} gave no usable answer for two weeks or more:** ${urls(list)}. Open them in a browser, and write down the result and the day.`,
    ),
    ...line(
      map('overdue'),
      (list) =>
        `**${count(list, 'map record')} ${are(list)} past the review date:** ${names(list)}.`,
    ),
    ...line(
      map('soon'),
      (list) => `**${count(list, 'map record')} to review within a month:** ${names(list)}.`,
    ),
    ...line(
      due?.pages ?? [],
      (list) =>
        `**${count(list, 'text or fee table', 'texts and fee tables')} last reviewed more than six months ago:** ${titles(list)}. Take a few each week.`,
    ),
    ...line(
      due?.sources ?? [],
      (list) =>
        `**${count(list, 'source')} last checked more than six months ago:** ${titles(list)}. Take a few each week, the most used ones first.`,
    ),
  ];
}

function describeLoading(file: DueFile, doc: Doc): string {
  const { title, state, page, byHand, command, guide } = file;
  return [
    `**${plain(title)} ${state === 'late' ? 'is late' : 'is due'}:** ${describeWait(file)}.`,
    `Download it from ${link(page, 'this page')}${byHand ? ' in a browser' : ''}, then ${code(command)}.`,
    ...(guide ? [`Read ${doc(guide)} first.`] : []),
  ].join(' ');
}

function warnOfEnd(pushedOn: string, today: string, doc: Doc): string[] {
  const end = addDays(pushedOn, quietDays);
  return addDays(today, quietNotice) < end
    ? []
    : [
        `**GitHub stops this weekly look around ${formatDate(end)}** unless something is pushed to the project before. ${doc('docs/operations.md')} says how to switch it on again.`,
      ];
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

function foldsOf({ due, links, releases }: Results, most: number): string[] {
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
        (item) =>
          `${plain(item.title)}: ${describeWait(item)}. It brings ${plain(describeMeasures(item, 12))}. Last looked at on ${item.checkedOn}.`,
      ) ?? [],
      'npm run due',
    ),
    ...fold(
      'Dates to settle',
      due?.dates.map(
        ({ date, title, state, url, file: path }) =>
          `${date}: ${plain(title)}, ${state}. ${url ? link(url, 'Source') : ''} ${file(path)}`,
      ) ?? [],
      'npm run due',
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
      'npm run due',
    ),
    ...fold(
      'Texts and fee tables to review',
      due?.pages.map(
        ({ kind, title, reviewedOn, file: path }) =>
          `${reviewedOn}: ${plain(title)} (${kind}), ${file(path)}`,
      ) ?? [],
      'npm run due',
    ),
    ...fold(
      'Sources to check, the most used ones first',
      due?.sources.map(
        ({ title, checkedOn, uses, url, byHand }) =>
          `${checkedOn}: ${link(url, title)}, used by ${uses}${byHand ? ', closed to automated tools' : ''}`,
      ) ?? [],
      'npm run due',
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
