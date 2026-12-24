# Building a page

A page is a folder in `src/web/pages/`. The build finds it, so no other file has to change. [architecture.md](architecture.md) says how the parts work together, and `src/web/pages/glossary/` is the example to copy: a list with filters, a page for each record, and an island.

```
src/web/pages/<name>/index.ts               what the page is: addresses, data, title, search
src/web/pages/<name>/<name>.tsx             how it looks
src/web/pages/<name>/<name>.css             only what no component has, every class ".<name>-…"; only this page loads it
src/web/pages/<name>/parameters.ts          what may stand after the "?", if anything
src/web/pages/<name>/<part>.island.tsx      a part that needs a script, if any
src/data/publish/<name>/index.ts            files that the page offers, if they are not there yet
tests/unit/web/pages/<name>.test.ts         what the worker writes
tests/e2e/<name>.spec.ts                    what a reader does in a browser
```

## From an empty folder to a page

The steps build a small page at `/documents`, which is not on the site: every source, with a filter.

**1. Look first.** `npm run gallery` serves the site with the gallery of all components at `http://localhost:3000/gallery`. It builds the site again when a file changes, so reload the page in the browser. `PORT=4300` sets another port.

**2. The address.** Only `src/shared/links.ts` knows where a page is. Links in the data name pages of this site, such as `glossary/barrel`, and every page that is planned is there already. A new kind of page needs its line in `pages` and in `addresses` there, and its two names in `src/web/lib/labels.ts`. Then `linkAddress('glossary')` gives the address of a form. The example is no page of the site, so it writes its own.

Look at what an id leads to. `glossary/barrel` has a page of its own, but `calendar/<event>`, `licensing/<block>` and `fees/<table>` lead to a place on one page. That page has to give the element with the record the same `id`. The general tests follow every link.

**3. `parameters.ts`** lists what may follow the "?", each with its usual value. A page also lists here what its islands keep in the address. `words()`, `oneOf()`, `manyOf()`, `month()` and `wholeNumber()` are in `lib/query.ts`.

```ts
import { words } from '../../lib/query.ts';

export const filters = { q: words({ longest: 60 }) };
```

A choice needs its name for the notice and the words of each option: `oneOf({ what: 'kind', options: { '': 'All kinds', law: 'Laws' }, usual: '' })`. When the options are records, such as the layers of the map, write a function that takes them and gives the parameters. `load()` and the island then both call it.

**4. `documents.tsx`** draws what it is given. It works nothing out and reads no record.

```tsx
import { FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { TextField } from '../../components/field/field.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { Empty } from '../../components/message/message.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { SourceList, type ListedSource } from '../../components/source/source.tsx';
import { quote, type QueryNotice } from '../../lib/query.ts';
import { filters } from './parameters.ts';

export interface DocumentsProps {
  q: string;
  notices: readonly QueryNotice[];
  /** The ones that there is room for. */
  documents: ListedSource[];
  found: number;
  total: number;
}

export const DocumentsPage = ({ q, notices, documents, found, total }: DocumentsProps) => (
  <>
    <PageTop title="Documents" lede="Every document that this site relies on.">
      <AddressNotice notices={notices} />
    </PageTop>
    <Section id="list" title="All documents" hideTitle>
      <LiveForm
        results="documents"
        action="/documents"
        label="Filter the documents"
        count={`${found} of ${total} documents`}
        chosen={[q && quote(q)]}
      >
        <FilterItem size="wide">
          <TextField
            id="documents-words"
            name="q"
            type="search"
            label="Title"
            value={q}
            longest={filters.q.longest}
          />
        </FilterItem>
      </LiveForm>
      <div id="documents">
        {found ? (
          <SourceList sources={documents} />
        ) : (
          <Empty title={`No document has ${quote(q)} in its title`}>
            <p>Try one word of the title.</p>
          </Empty>
        )}
        {found > documents.length && (
          <p>These are the first {documents.length}. A word of the title above finds the others.</p>
        )}
      </div>
    </Section>
  </>
);
```

**5. `index.ts`** joins them. The comments in `lib/page.ts` explain every field.

```ts
import { listedSource } from '../../lib/cites.ts';
import type { PageModule } from '../../lib/page.ts';
import { readQuery } from '../../lib/query.ts';
import { DocumentsPage, type DocumentsProps } from './documents.tsx';
import { filters } from './parameters.ts';

/** So many fit into a page of 200 KB. */
const most = 100;

export default {
  id: 'documents',
  paths: ['/documents'],
  load({ site, query }) {
    const { values, notices } = readQuery(query, filters);
    const fits = (title: string) => title.toLowerCase().includes(values.q.toLowerCase());
    const found = site.sources.filter(({ title }) => fits(title));
    return {
      ...values,
      notices,
      total: site.sources.length,
      found: found.length,
      documents: found.slice(0, most).map(({ id }) => listedSource(site, { source: id })),
    };
  },
  head: ({ total }) => ({
    title: 'Documents behind the figures',
    description: `The ${total} documents that this site relies on, with publisher and date.`,
  }),
  component: DocumentsPage,
  addresses: () => ['/documents'],
  examples: () => ['/documents?q=act'],
} satisfies PageModule<DocumentsProps>;
```

The page works now, with and without JavaScript, and the general tests open it. `examples()` gives addresses with a query, so that the tests open the page with each of its parameters. These fields are left out here:

- `nav: { order, place }` puts the page into the header, with its short name from `lib/labels.ts`. `bar` is for Explore, Map, Business and Ask, which stand there on every screen but a phone's. `menu` is for the others. The orders are Explore 10, Map 20, Business 30, Ask 40, Licensing 50, Calendar 60, Guide 70, Glossary 80 and Sources 90. A page that is reached in another way has none.
- `within: 'map'` is for such a page when it belongs to one in the header. The header then marks that page as the place where the reader is, as it does on a state and a facility. The footer names the pages that the header leaves out, in `shell/navigation.ts`.
- `search: (site) => entriesOf(site, 'calendar')`, with `entriesOf()` from `lib/entries.ts`, is all that the site search needs. It finds the page and every record on it. What people say and no record has, such as "light" for gas power plants, goes into `lib/everyday-words.ts`.
- `isWide: true` takes away the gutters, for a page that fills the window as the map does. Its ordinary parts then stand in an element with the class `page`.
- A page for each record has a second path, `/documents/:id`, and lists every address in `addresses()`. `load()` returns `new NotFound()` when `site.find()` finds nothing.

`load()` also gets `find`, the site search. For words that a reader types, `find(q, { kind: 'Term' })` is better than a search of your own: it ranks the entries of one kind, knows their other names and forgives small mistakes in the spelling. `readAs` says how it read a word. `src/web/pages/glossary/index.ts` uses it.

**6. Test it, look at it, and check the sizes.** The last three sections say how.

## Components

Take what is there before you write anything. The gallery shows each one in every state.

| Component                                                                            | Use it for                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PageTop`                                                                            | The start of every page, with its only `h1`, a first paragraph, the way back and the margin                                                                                                                                                                                                                   |
| `Section`                                                                            | Every part below it, with an `h2`. `side` puts a method, a limit or sources into the margin                                                                                                                                                                                                                   |
| `Table`                                                                              | Every table. `phones` is `scroll` for numbers, `stack` for words, `brief` for a register. `groups` are parts with a title. On a phone a shade at the side says that a table goes on. A column can have a line `below`, `plain` or `oneLine` cells, and a `headAs` that shows the years above strips of months |
| `Figure`, `FigureValue`, `FigureMonth`                                               | One official figure with unit, month, status and source                                                                                                                                                                                                                                                       |
| `KeyFigures`                                                                         | The table of the main measures with their changes and trends, on the start page                                                                                                                                                                                                                               |
| `Comparison`                                                                         | Some measures in one month and in another one, with the changes, from `compareMeasures()`                                                                                                                                                                                                                     |
| `YearlyTable`                                                                        | The averages of whole years for one to four measures, each with its own months                                                                                                                                                                                                                                |
| `Average`, `YearCoverage`                                                            | An average from `averageOf()` or `yearlyAverages()`, with its kind and the months in it                                                                                                                                                                                                                       |
| `StatusMark`, `StatusWord`, `StatusSummary`, `CertaintyWord`                         | How final a month or a date is. Never write these words yourself                                                                                                                                                                                                                                              |
| `MonthsStrip`, `MonthsLegend`, `YearScale`                                           | Which months are on record, one block each                                                                                                                                                                                                                                                                    |
| `TwoFiguresNotice`, `TwoFiguresCell`                                                 | Two publications that do not agree                                                                                                                                                                                                                                                                            |
| `FreshnessStrip`                                                                     | The newest month of each publication, what is known about the next one once it could be out, and a newer month without a usable figure                                                                                                                                                                        |
| `LineKey`, `LineLegend`, `lineOf()`                                                  | The line of a measure. A measure has the same line on every page                                                                                                                                                                                                                                              |
| `chart/chart`, `chart/bars`, `Chart`, `Bars`                                         | Lines over time, and bars for the parts of a total or for years. See [Charts](#charts)                                                                                                                                                                                                                        |
| `MapStill`, `PlacedMap`, `LiveMap`                                                   | Facilities on the map: a picture, one state or one record, and the map of an island. See [The map](#the-map)                                                                                                                                                                                                  |
| `Facts`, `NotStated`                                                                 | Terms with values in the margin. `across` for a record in the wide column                                                                                                                                                                                                                                     |
| `SourceLink`, `Sources`, `SourceList`                                                | One source in a sentence, some below a figure, a list at the end of a page                                                                                                                                                                                                                                    |
| `CitedText`                                                                          | Paragraphs, each with the place in the law beside it. The text is a string or the parts from `linkTerms()`                                                                                                                                                                                                    |
| `LinkedText`                                                                         | One text of the records with links in it, from `linkTerms()`                                                                                                                                                                                                                                                  |
| `LegalNote`                                                                          | The margin at the top of every page that explains the law or lists fees: no advice, who decides, the day of review. There is no other wording for this. The names are in `lib/authorities.ts`                                                                                                                 |
| `Citation`, `CopyButton`                                                             | A citation to copy. A copy button with a text of another element                                                                                                                                                                                                                                              |
| `Terms`                                                                              | What the terms of a source allow and what this site does with it, from `ruleOf()` for one source and `rulesOf()` for several                                                                                                                                                                                  |
| `Downloads`                                                                          | Files of `/data/v1/`, with their sizes from `fileSize()`                                                                                                                                                                                                                                                      |
| `CostTable`                                                                          | Costs in groups that are never mixed, each with a sum that says what it leaves out. `linked` for rows that links lead to                                                                                                                                                                                      |
| `PublisherFiles`                                                                     | The files that figures were read from, with their date, address and checksum, from `publisherFile()`. The newest show and the rest is folded                                                                                                                                                                  |
| `Amount`, `AmountTotal`, `Steps`                                                     | Money, a sum that says what it leaves out, the steps of a business route                                                                                                                                                                                                                                      |
| `DatedList`                                                                          | Dates with what happens and the source, from `datedItems()` in `lib/dates.ts`. `file` offers an entry as a file for a calendar program                                                                                                                                                                        |
| `LayerShape`, `LayerMark`, `LayerCounts`, `ShapeLegend`, `RecordEntry`, `RecordList` | Kinds of facilities, and a facility in a list. `besideLegend` for a list beside the legend of the map, which then leaves the words of the marks out on wide screens                                                                                                                                           |
| `MarkSheet`                                                                          | The marks of a list of more than about fifty facilities, each drawn once. `RecordEntry` takes its id as `sheet`                                                                                                                                                                                               |
| `RecordFacts`, `StatusValue`, `PositionValue`, `CapacityValue`, `EvidenceList`       | What the sources say about one facility. `toRecordDetails()` in `src/shared/record-details.ts` makes its props                                                                                                                                                                                                |
| `LiveForm`, `FilterItem`                                                             | The filters of a list, or with `purpose="choices"` what a page is worked out for. `FilterBar` for fields in an island                                                                                                                                                                                         |
| `TextField`, `SelectField`, `CheckBox`, `CheckBoxes`                                 | Fields with a label. `number` for amounts, `hint` for what it is about, `problem` for what is wrong with it                                                                                                                                                                                                   |
| `Segmented`, `SegmentedLinks`                                                        | Two to four options of one thing, in an island or as links                                                                                                                                                                                                                                                    |
| `Chips`                                                                              | What is chosen, each with a way to take it out                                                                                                                                                                                                                                                                |
| `Button`, `LinkButton`, `TextButton`, `ButtonRow`                                    | An action, a link that looks like one, a small one in a text. One `main` button in a view at most                                                                                                                                                                                                             |
| `SiteLink`, `ExternalLink`, `FileLink`, `JumpLink`                                   | Every link: a page, another site, a file, a place on the same page                                                                                                                                                                                                                                            |
| `LinkList`, `NextSteps`                                                              | Related pages, and the few places to go from a page                                                                                                                                                                                                                                                           |
| `GroupedList`                                                                        | Many pages or records in groups that a reader recognises, each with a line of text. `brief` has the names alone, in two columns                                                                                                                                                                               |
| `Pager`                                                                              | The pages before and after this one, when pages are read in an order                                                                                                                                                                                                                                          |
| `Notice`, `AddressNotice`                                                            | What changes how the figures beside it are read. What a link asked for that is not on record. With `jumps` it leads to a field that stands far below                                                                                                                                                          |
| `Empty`, `Waiting`, `Failed`, `ProblemLine`                                          | Nothing found, still loading, not loaded, a line about a mistake                                                                                                                                                                                                                                              |
| `MissingList`                                                                        | What readers look for and do not find: the reason, mostly from `data/topics/`, and the way to the closest there is                                                                                                                                                                                            |
| `Fold`                                                                               | What few readers need. It is open on paper                                                                                                                                                                                                                                                                    |
| `SearchForm`                                                                         | The site search in the middle of a page: `<SearchForm id="home-words" />`. It suggests while one types                                                                                                                                                                                                        |
| `FindBox`                                                                            | Its field with the suggestions, for another form that leads to `/search`                                                                                                                                                                                                                                      |
| `NamedThing`, `NotCovered`, `ResultGroup`                                            | What the words name, a subject that is not on this site, and the results of one kind                                                                                                                                                                                                                          |
| `Answer`, `Turn`, `ChangeForm`, `Questions`                                          | An answer of the assistant with everything that belongs to it, a question whose answer is on its way or did not come, the fields that change how it was read, and questions to press. See [Questions](#questions)                                                                                             |
| `AskForm`, `AskThis`                                                                 | A field for a question on another page, and a button that asks what the reader has typed there                                                                                                                                                                                                                |
| `AddressLink`                                                                        | A link whose address the assistant has written. A strange address is shown as text                                                                                                                                                                                                                            |

`lib/places.ts` has the names for a text: `stateTitle()` and `stateInText()` for "Rivers State" and "the Federal Capital Territory", and `kindInText()` for "LNG plant" or "oil and gas fields".

A part that a second page needs moves into `components/<name>/`, with a `<name>.gallery.tsx` that shows its states. Nothing imports from another page.

**Styles.** A page has one CSS file, named after its folder, and its classes start with that name. No other page loads it, so a component never relies on a class of a page. Sizes, spaces and colours come from `styles/tokens.css`. The breakpoints are 45, 62.5, 80 and 90em, so they follow the size of the text; `max-width` ends just below, at `44.999em`. `.lede`, `.prose`, `.note`, `.quiet`, `.num`, `.nowrap`, `.flow`, `.cols`, `.sr` and `.print-only` are in `styles/base.css`.

### Charts

A chart is a finished island: `chartProps()` in `components/chart/chart-props.ts` takes the ids of the measures, and the page places it. It brings its sentence, readout, table, files, sources and citation, and the heading above it is yours.

```tsx
// load():  chart: chartProps(site, { id: 'oil', measures: ['combined', 'crude'], from: '2024-01' })
<Island of="chart/chart" when="visible" props={{ ...chart, openedOn: today }} />
```

Its sentence gives the newest, the highest and the lowest figure as they are published. When the page tells more, pass its own: `sentence: describeCourse(courseOf(measure))` says how the line runs, with the figures as the table below has them. An empty text leaves the sentence out. The measures have the unit and the digits of `shownMeasures()`, so a chart never differs from the text beside it. `openedOn` is the day in its citation, which `chartProps()` leaves out because it is the only part that changes with the day.

A line is told apart by its colour, by the name at its end and by a mark of its own form, which `markPath()` in `components/line-key/marks.ts` draws. The mark stands at the end of the line, at the month that is read, in the key and in the saved image. A filled one is a reported figure, an open one a provisional figure.

`mode` shows an index or a change. `partsProps()` in the same file makes the parts of a total for `chart/bars`, and `barsProps()` any other bars. The parts are in the unit of the publisher, so that a reader sees what its rounding leaves over. A page that also names them in a sentence takes `describeParts()`, which has the same shares. An island of your own takes `Chart`, `ChartTable` and `ChartFiles` with the figures of `showMeasures()`, because an island cannot stand inside another one.

### The map

`load()` makes a map from the records, and a component of `map/map.tsx` shows it. This is the whole of it for a state:

```tsx
// load():  map: stateMap(site, 'rivers')      from components/map/maps.ts
<PlacedMap {...map} />
```

`recordMap(site, id)` makes the small one for the margin of a record, and `stateBox(site, id)` gives the part of the map that shows a state. `stillMap(site, { label: 'Map of Nigeria', show: 'nigeria' })` makes a picture for `<MapStill id="country" still={still} />`, which needs no script and adds about 30 KB to a page. It is as wide as its place, and nearly as high, so put it into a column or beside another one in `MapPair`. The types of the props are `PlacedMapProps` in `map/map.tsx` and `Still` in `map/still.ts`.

For filters, a list or the address, use `LiveMap` in an island of your own:

```tsx
// load():  still: startMap(site, { label: 'Map of the facilities on record', show: 'nigeria' })
<div class="documents-map">
  <LiveMap
    id="documents-map"
    still={still}
    home="nigeria"
    homeLabel="Show the whole country"
    filter={{ layers, state, q }}
    chosen={record}
    onChoose={(id) => setRecord(id)}
  />
</div>
```

It fills its place, so give the place a height, and `height: auto` on paper. `show` and `home` are the same view. `isPage` is only for a map that is the whole page: then the wheel and one finger move the map and no longer the page. The list beside it filters with `filterRecords()`, so that both show the same. `tests/fixtures/pages/map-trial/` uses every part of it, with the address.

### Questions

`/ask` is one island, `ask/conversation`, and works as a form without a script. It knows the answers from `src/assistant/contract.ts` alone. The page can be older or newer than the assistant, so `readAnswer()` in `components/answer/read.ts` reads every answer first: what it does not know becomes text, and nothing that says something is dropped. Never look at the words of an answer to decide what to show.

- `load()` gets `ask(question)`, which gives an answer for the page that the form asked for. Only `/ask` uses it.
- To lead to it with the reader's words, use `AskForm` or `AskThis`. They send the question in the body of a request. A link to a ready question is `askAddress(question)` from `src/shared/asking.ts`, which puts it behind the "#". No page of the site writes a question after the "?", because servers keep that in their logs. The one place where a reader can do it is the search: its form sends whatever was typed. Its suggestions stop asking the server as soon as `isQuestion()` says that the words are a question, and offer `/ask` instead. The first word or two may have been looked up by then.
- `cleanQuestion()` and `problemWith()` in the same file decide what a question is, for the field, a form and a link alike. What they refuse is not sent, not kept and not shown as a question.
- What the page promises about privacy has to stay true. The questions are in the memory of the tab, and a button clears them there. The history of the browser keeps their addresses, which no page can clear, so the page says so. A form that was sent stays in the browser as well, because the Back button could not show it again otherwise. Its title does not name the question.
- `components/answer/arrange.ts` decides what stands where. The answer, how it was read, its short facts and the first links come first, then the sources, and texts and long tables last. A new kind of block gets its place there. The title, the status and the first text are one group, which gets the focus when the answer comes. `tellAnswer()` in `citation.ts` gives its words, also for the line that screen readers hear.
- `pages/ask/talk.ts` holds the questions of a visit without a browser, so that its tests can play any order of answers. `pages/ask/reading.ts` turns the fields below an answer into a question in plain words. It keeps what the reader has chosen apart from what a measure has: `fitReading()` gives the nearest months, and `describeFit()` says what is missing. When you change such a sentence, `tests/unit/web/pages/ask.test.ts` asks it for every measure.
- The questions that the page offers are written from the records in `pages/ask/examples.ts`, one of each kind, and the same test asks them all.

## Lists that follow the reader

`LiveForm` is a form that asks for the same page with other values. `load()` does the filtering, so the list works without a script and there is none to write. The list stands in the element whose id is `results`. Give the whole count, such as "12 of 169 terms", say with `Empty` why nothing is there, and offer one way out. Its link to other values of the form works without a new page, as the one that clears the filters does, and the count then has the focus. `chosen` has what is chosen in words. It is printed with the list, because the fields are not. A form far below the top names its part of the page in `action`, `linkAddress('licensing', {}, 'blocks')`, so that readers come back to it. If an island on the same page keeps values in the address, name them in `keep`.

Only the list, the count and the notices are put in place. What else depends on a filter, such as a sentence above the list, goes into the element with the results.

With `purpose="choices"` the same form changes a whole page, as on the page of a business: its texts, steps and sums stand in the element with the results. A group of boxes that begins with one ticked needs `otherwise={{ name, value }}` in `CheckBoxes`, which is sent when none is ticked. What an island keeps behind the "#" of the address, such as `#quotes=land:5`, stays there after a change.

## Islands

Write one only for what a form or a link cannot do: a chart to point at, a map, a calculator. `glossary/converter.island.tsx` shows the usual shape, and the page places it by its folder and its name: `<Island of="glossary/converter" when="visible" props={…} />`.

- The worker draws the island first, from its props. The browser must draw the same, so no clock, no window and no stored value before an effect.
- Props are small JSON. Figures come from `/data/v1/` with `fetchJson()`.
- `useAddress(values, parameters)` keeps what the reader chose in the address, with the parameters that `load()` reads. Then a shared link, a reload and a print show the same. It also takes away the notices about the values that were replaced. Do not change the address in another way.
- `useAnnouncement(text)` gives the text for a line with `role="status"`, once the reader has stopped changing things. A result that follows every keystroke needs it.
- `packMeasure()` and `unpackMeasure()` in `src/shared/packed.ts` carry a measure of `shownMeasures()` into the browser in a short form. `packedFile(id)` is the address of any other one.
- A link that the island can follow itself is a `SiteLink` with `onFollow`. It stays a link for a new tab and for a page without scripts.
- Without a script the part must still say something true. Make it a form if you can, with a button that has `data-without-script`. Otherwise mark what needs the script with `data-needs-script`.
- `when="visible"` is the usual choice. `now` is for what stands at the top.
- Put the calculation into a `.ts` file beside it, and test it there.

## Files that a page offers

Files for programs, calendars and spreadsheets are publications. Each is a folder in `src/data/publish/` whose `index.ts` has a function as its default export. It gets the records and gives files by their path below `/data/v1/`:

```ts
import { toCsv } from '../../../shared/csv.ts';
import type { Publication } from '../publication.ts';

export default (({ sources }) => ({
  'documents.csv': toCsv([
    ['title', 'publisher', 'address'],
    ...sources.map(({ title, publisher, url }) => [title, publisher, url]),
  ]),
})) satisfies Publication;
```

- The end of the name sets the type: `.csv`, `.json`, `.geojson`, `.ics` or `.xml`. A JSON file is an object, and the others are texts.
- A file with figures needs `creditFor(data, sources, 'aggregates')`, or `'rows'` when each row is one company, place, licence or incident. It stops the build when the terms of a source do not allow that. The text files say in each row where a figure is from, with `originCells()`.
- `load()` gets `fileSize`, so `fileSize('/data/v1/documents.csv')` gives the bytes for `Downloads`. It throws when there is no such file.
- `npm run generate` finds a new folder. The test of a publication is `tests/unit/data/publish/<name>.test.ts`.
- The files of every series, of every measure that the site works out and of every table are there already, such as `/data/v1/series/gas.csv`, `/data/v1/derived/condensate.csv` and `/data/v1/tables/<id>.json`. [architecture.md](architecture.md#the-forms-of-the-data) lists them.

## Figures and sources

- **No figure without its unit, month, status and source.** `Figure` asks for all of them. In a table the caption or a column says them.
- **Nothing is typed into a page.** Figures, dates, fees and names come from `data/`. A number that must stand in the code, such as a factor, has a source on record, and the page links to it with its page number.
- `citedSource(site, cite)` and `listedSource(site, cite)` in `lib/cites.ts` turn the `cites` of a record into what the components show. They also say when a link is dead, and a list leads to the page about each source.
- `datedItem()` and `datedItems()` in `lib/dates.ts` turn events of the calendar into the entries of a `DatedList`, with the days on which an event comes round. The id of an event is on its first entry. `timesOf()` gives the days alone, for a page that puts them in an order of its own, and `calendarFiles` in `src/shared/calendar.ts` has the names of the `.ics` files.
- `linkTerms(site, texts, except)` in `lib/term-links.ts` links each glossary term at its first use. Give it all texts of the page at once, in the order in which a reader meets them.
- An event names the topics that explain its rule in `guide`, and its licensing round in `round`. Ask these fields, never the id or the title.
- **What a page says about a measure** comes from `src/shared/`. `shownMeasures(site)` gives every measure as pages show it, with one name for all headings, tables and links and with gas as a daily average, and `summarise(measure, today)` works out the rest: the newest figure, its changes, the lowest and highest month, the average of each year, the months without a figure and the notes. `courseOf(measure)` is the part that `describeCourse()` needs, for a page that shows nothing else of it. `words.ts`, `summary.ts`, `coverage.ts` and `freshness.ts` write it in words, and `breakDown()` in `parts.ts` splits a total. A missing month is never zero.
- **A second official figure stands beside the first.** `yearsWithTwoFigures(measure)` in `src/shared/averages.ts` has the years for which an annual report gives another figure than the months, and `opposedYears(measure)` those in which the two do not even go the same way. `reconciledFigures(site)` in `lib/reconciled.ts` has the months that a report gives again. A page that shows such a year or month names both figures or leads to them. In a table, `TwoFiguresCell` puts them into one cell.
- A citation ends with `shownHere(today)` from `src/shared/citation.ts`: this site and the day. With `withAddress` the copy also has the address of the page.
- `authorityOf(site, name)` in `lib/authorities.ts` gives an authority its full name and the term that explains it. `termsOn(site, page)` in `lib/uses.ts` gives the terms that a page uses, `feesFor(site, term)` the fee tables that name a permit in their title, and `addUp()` in `src/shared/costs.ts` adds amounts, with one sum for each currency.
- `feePlace({ table, row })` in `lib/fees.ts` is the place of one fee on the page with the official fees: `<SiteLink to="fees" place={feePlace(fee)}>`.
- Numbers, dates and money are written with `src/shared/format.ts` and `periods.ts`, never with `toFixed()` or `Intl`.
- `today` comes from the request. Never ask the clock.
- What the terms of a source do not allow is not in the data. Do not add it to a text.

The smallest use, in `load({ site, today })`:

```ts
const measure = shownMeasures(site).get('combined');
if (!measure) return new NotFound();
const { newest, monthBefore } = summarise(measure, today);
return {
  // "about 1.72 million barrels of oil and condensate a day"
  amount: newest && amountInWords(newest.value, measure, { of: nameInText(measure), about: true }),
  // "+29.03 (+1.7%) from October 2026"
  change: monthBefore && formatComparison(monthBefore, measure),
};
```

## Words

- A name that several pages use is written once, in `lib/labels.ts`: the pages, the kinds of records, of sources and of dates, what a source allows and what is known about its link.
- Plain English, short sentences, sentence case. No dashes between clauses, no exclamation marks, no praise.
- The last section of a page is a `NextSteps` with the title "Where to go from here". The same thing has the same name, unit and line on every page.
- The title of a page states the finding or names the thing. A label says what the reader gets, not how the page works.
- Say what is not known and why: "Not stated" when no source gives it, "not published yet" when it will come. `describeMissing()` in `src/shared/words.ts` has a sentence for each reason.
- Texts of the records are shown as they are. To shorten one, use `firstSentence()` or `shorten()` from `lib/text.ts`. `paragraphsOf()` parts a long one.
- The site is no official publication, and no page may sound like one.
- What people call a thing in everyday speech stands in `lib/everyday-words.ts`, for the site search alone. When a word has another meaning in the industry, as "light" has, `everydayMeanings` there says how the search took it.
- Titles have at most 65 characters and descriptions 20 to 160. Both are different on every address. `toTitle()` and `toDescription()` cut what is too long.

## Tests

The general tests find a new page by themselves. They open every address, also those from `examples()`, and check headings, ids, links, titles, labels, classes without a style, and sizes and times with twice the data. Each parameter has to be in an example, and a value that is not on record has to give a notice. In a browser they check accessibility in both themes, 320 px, large text, the security policy, no JavaScript, and that an island draws the same as the worker. Write only what is special about the page:

- `tests/unit/web/pages/<name>.test.ts` opens addresses with `openSite()` from `../site.ts`: every record is there with its sources, each filter and count, nothing found, a wrong value in the address, an id that does not exist. Pass `today` when the page depends on it, `data` with a changed record for a state that no record has today, and `published` when the build would refuse to publish that `data`.
- A test for each `.ts` file with a calculation, against figures from the publisher or worked out by hand.
- `tests/e2e/<name>.spec.ts` is for the browser: the filter while typing, the keyboard, a reload, the way back, no JavaScript. Import `test` from `./fixtures.ts`, which fails on any error in the console.
- Expected values come from `data/`, never from the code under test and never typed in, because the data grows.

```
npm run format
npm run typecheck
npm run lint
node --test tests/unit/web/pages/<name>.test.ts
node --test tests/unit/web/every-address.test.ts tests/unit/web/styles.test.ts
npx playwright test tests/e2e/<name>.spec.ts tests/e2e/every-page.spec.ts
npm run check
```

`typecheck` and `lint` also write the lists of pages, so run one of them after you add a folder. `E2E_PORT=4300` sets the port of the browser tests, for when several people test on one machine.

Then look at every state at 1440, 1024, 768, 390 and 320 px, in both themes, without JavaScript, with text at 200% and on paper. The site uses the font of the reader's system, so also look with a wide one: DejaVu Sans, which the checks on GitHub use, takes about a seventh more room than Arial.

## Limits

A page has at most 200 KB of HTML and takes at most 10 ms to write, also when there is twice as much of every record. `tests/fixtures/double.ts` makes that data from the real records. The scripts that every page loads stay below 40 KB together, and the worker starts in less than 400 ms. `npm run test:limits` prints the time of each kind of page.

- `oncePer()` in `src/shared/once.ts` keeps what is worked out from all records, such as a sorted list. The first reader still waits for it.
- A list that grows with the data is cut, says how many there are, and leads to the rest.

## Mistakes to avoid

- **Looking up ids from an address with `site.get()`.** It throws. `get()` is for ids in records, `find()` for ids from readers.
- **Sending the whole record to an island.** Its props are part of the page. Send what it shows.
- **A field without a name from `parameters.ts`.** The value would be lost without a script.
- **An `id` twice on a page.** Start the ids of fields with the name of the page or the part.
- **A link in a component with a typed address.** Use a site link, such as `glossary/barrel`. Lint refuses `<a>`.
- **`style="…"`.** The security policy blocks it. Use a class, or an attribute of an SVG element.
- **Changing a record.** All requests share the records, so their types are read-only and the tests freeze them. Copy a list before you sort it: `[...site.assets].sort(…)`. `toSorted()` is too new for the oldest browsers.
- **Reading `query` without `readQuery()`.** Anyone can write a link. Lint refuses `query.get()` in a page.
- **A colour, a line or a shape alone.** Say it in words as well.
- **Empty places for later.** Leave a part out until there is something to show.
