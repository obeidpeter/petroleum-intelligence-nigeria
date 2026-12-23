# Building a page

A page is a folder in `src/web/pages/`. The build finds it, so no other file has to change. [architecture.md](architecture.md) says how the parts work together, and `src/web/pages/glossary/` is the example to copy: a list with filters, a page for each record, and an island.

```
src/web/pages/<name>/index.ts               what the page is: addresses, data, title, search
src/web/pages/<name>/<name>.tsx             how it looks
src/web/pages/<name>/<name>.css             only what no component has, every class ".<name>-…"
src/web/pages/<name>/parameters.ts          what may stand after the "?", if anything
src/web/pages/<name>/<part>.island.tsx      a part that needs a script, if any
tests/unit/web/pages/<name>.test.ts         what the worker writes
tests/e2e/<name>.spec.ts                    what a reader does in a browser
```

## From an empty folder to a page

The steps build a small page at `/documents`, which is not on the site: every source, with a filter.

**1. Look first.** `npm run gallery` serves the site with the gallery of all components at `http://localhost:3000/gallery`. It builds the site again when a file changes, so reload the page in the browser. `PORT=4300` sets another port.

**2. The address.** Only `src/shared/links.ts` knows where a page is. Links in the data name pages of this site, such as `glossary/barrel`, and most of them are there already. A new kind of page needs a line in `addresses` there and a name in `src/web/lib/link-label.ts`. Then `linkAddress('glossary')` gives the address of a form. The example is no page of the site, so it writes its own.

**3. `parameters.ts`** lists what may follow the "?", each with its usual value. `words()`, `oneOf()`, `manyOf()`, `month()` and `wholeNumber()` are in `lib/query.ts`.

```ts
import { words } from '../../lib/query.ts';

export const filters = { q: words() };
```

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

export interface DocumentsProps {
  q: string;
  notices: string[];
  documents: ListedSource[];
  total: number;
}

export const DocumentsPage = ({ q, notices, documents, total }: DocumentsProps) => (
  <>
    <PageTop title="Documents" lede="Every document that this site relies on.">
      <AddressNotice notices={notices} />
    </PageTop>
    <Section id="list" title="All documents" hideTitle>
      <LiveForm
        results="documents"
        action="/documents"
        label="Filter the documents"
        count={`${documents.length} of ${total} documents`}
        filtered={q !== ''}
      >
        <FilterItem size="wide">
          <TextField id="documents-words" name="q" type="search" label="Title" value={q} />
        </FilterItem>
      </LiveForm>
      <div id="documents">
        {documents.length ? (
          <SourceList sources={documents} />
        ) : (
          <Empty title={`No document has “${q}” in its title`}>
            <p>Try one word of the title.</p>
          </Empty>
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

export default {
  id: 'documents',
  paths: ['/documents'],
  load({ site, query }) {
    const { values, notices } = readQuery(query, filters);
    const fits = (title: string) => title.toLowerCase().includes(values.q.toLowerCase());
    return {
      ...values,
      notices,
      total: site.sources.length,
      documents: site.sources
        .filter(({ title }) => fits(title))
        .map(({ id }) => listedSource(site, { source: id })),
    };
  },
  head: ({ total }) => ({
    title: 'Documents behind the figures',
    description: `The ${total} documents that this site relies on, with publisher and date.`,
  }),
  component: DocumentsPage,
  addresses: () => ['/documents'],
} satisfies PageModule<DocumentsProps>;
```

The page works now, with and without JavaScript, and the general tests open it. Three fields are left out here:

- `nav: { label, order, place }` puts the page into the header. `bar` is for Explore, Map, Business and Ask, which stand there on every screen but a phone's. `menu` is for the others. The orders are Explore 10, Map 20, Business 30, Ask 40, Licensing 50, Calendar 60, Guide 70, Glossary 80 and Sources 90. A page that is reached in another way has none.
- `search(site)` gives the entries for the site search. Its `kind` is a word for the reader.
- A page for each record has a second path, `/documents/:id`, and lists every address in `addresses()`. `load()` returns `new NotFound()` when `site.find()` finds nothing.

**6. Test it, look at it, and check the sizes.** The last three sections say how.

## Components

Take what is there before you write anything. The gallery shows each one in every state.

| Component                                                                            | Use it for                                                                                               |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `PageTop`                                                                            | The start of every page, with its only `h1`, a first paragraph, the way back and the margin              |
| `Section`                                                                            | Every part below it, with an `h2`. `side` puts a method, a limit or sources into the margin              |
| `Table`                                                                              | Every table. `phones` is `scroll` for numbers to compare, `stack` for words, `brief` for a long register |
| `Figure`, `FigureValue`, `FigureMonth`                                               | One official figure with unit, month, status and source                                                  |
| `KeyFigures`                                                                         | The table of the main measures with their changes and trends, on the start page                          |
| `Average`, `YearCoverage`                                                            | An average, with the way it was worked out and the months in it                                          |
| `StatusMark`, `StatusWord`, `StatusSummary`, `CertaintyWord`                         | How final a month or a date is. Never write these words yourself                                         |
| `MonthsStrip`, `MonthsLegend`, `YearScale`                                           | Which months are on record, one block each                                                               |
| `TwoFiguresNotice`, `TwoFiguresCell`                                                 | Two publications that do not agree                                                                       |
| `FreshnessStrip`                                                                     | The newest month of each publication and when the next is expected                                       |
| `LineKey`, `LineLegend`, `lineOf()`                                                  | The line of a measure. A measure has the same line on every page                                         |
| `Facts`, `NotStated`                                                                 | Terms with values in the margin. `across` for a record in the wide column                                |
| `SourceLink`, `Sources`, `SourceList`                                                | One source in a sentence, some below a figure, a list at the end of a page                               |
| `CitedText`                                                                          | Paragraphs of a guide, each with its sources beside it                                                   |
| `Citation`, `CopyButton`                                                             | A citation to copy. A copy button with a text of another element                                         |
| `Downloads`                                                                          | Files of `/data/v1/`, with their sizes                                                                   |
| `Amount`, `AmountTotal`, `Steps`                                                     | Money, a sum that says what it leaves out, the steps of a business route                                 |
| `DatedList`                                                                          | Dates with what happens and the source                                                                   |
| `LayerShape`, `LayerMark`, `LayerCounts`, `ShapeLegend`, `RecordEntry`, `RecordList` | Kinds of facilities, and a facility in a list                                                            |
| `MapStill`, `PlacedMap`, `LiveMap`                                                   | Facilities on the map: a picture, one state or one record, and the map of an island. See below           |
| `LiveForm`, `FilterItem`                                                             | The filters of a list. `FilterBar` for fields in an island                                               |
| `TextField`, `SelectField`, `CheckBox`, `CheckBoxes`                                 | Fields with a label. `number` for amounts, `problem` for what is wrong with the value                    |
| `Segmented`, `SegmentedLinks`                                                        | Two to four options of one thing, in an island or as links                                               |
| `Chips`                                                                              | What is chosen, each with a way to take it out                                                           |
| `Button`, `LinkButton`, `TextButton`, `ButtonRow`                                    | An action, a link that looks like one, a small one in a text. One `main` button in a view at most        |
| `SiteLink`, `ExternalLink`, `FileLink`, `JumpLink`                                   | Every link: a page, another site, a file, a place on the same page                                       |
| `LinkList`, `NextSteps`                                                              | Related pages, and the few places to go from a page                                                      |
| `Notice`, `AddressNotice`                                                            | What changes how the figures beside it are read. A value in the address that is not on record            |
| `Empty`, `Waiting`, `Failed`, `ProblemLine`                                          | Nothing found, still loading, not loaded, a line about a mistake                                         |
| `Fold`                                                                               | What few readers need. It is open on paper                                                               |
| `SearchForm`                                                                         | The site search                                                                                          |

A part that a second page needs moves into `components/<name>/`, with a `<name>.gallery.tsx` that shows its states. Nothing imports from another page.

**Styles.** A page has one CSS file, named after its folder, and its classes start with that name. Sizes, spaces and colours come from `styles/tokens.css`. The breakpoints are 45, 62.5, 80 and 90em, so they follow the size of the text; `max-width` ends just below, at `44.999em`. `.lede`, `.prose`, `.note`, `.quiet`, `.num`, `.nowrap`, `.flow`, `.cols`, `.sr` and `.print-only` are in `styles/base.css`.

## Lists that follow the reader

`LiveForm` is a form that asks for the same page with other values. `load()` does the filtering, so the list works without a script and there is none to write. The list stands in the element whose id is `results`. Give the whole count, such as "12 of 169 terms", say with `Empty` why nothing is there, and offer one way out. If an island on the same page keeps values in the address, name them in `keep`.

## Islands

Write one only for what a form or a link cannot do: a chart to point at, a map, a calculator. `glossary/converter.island.tsx` shows the usual shape.

- The worker draws the island first, from its props. The browser must draw the same, so no clock, no window and no stored value before an effect.
- Props are small JSON. Figures come from `/data/v1/` with `fetchJson()`.
- `useAddress(values, parameters)` keeps what the reader chose in the address, with the parameters that `load()` reads. Then a shared link, a reload and a print show the same.
- Without a script the part must still say something true. Make it a form if you can, with a button that has `data-without-script`. Otherwise mark what needs the script with `data-needs-script`.
- `when="visible"` is the usual choice. `now` is for what stands at the top.
- Put the calculation into a `.ts` file beside it, and test it there.

## The map

`load()` makes a map from the records, and a component of `map/map.tsx` shows it. This is the whole of it for a state:

```tsx
load: (({ site }) => ({ map: stateMap(site, 'rivers') }), // index.ts, from map/maps.ts
  (<PlacedMap {...map} />)); // the page
```

`recordMap(site, id)` makes the small one for a record. `stillMap(site, { label: 'Map of Nigeria', show: 'nigeria' })` makes a picture for `<MapStill id="country" still={still} />`, which needs no script and adds about 30 KB to a page. For filters, a list or the address, use `LiveMap` in an island of your own: `tests/fixtures/pages/map-trial/` does all of it in one file. Give its place a height, and `height: auto` on paper. The list beside it filters with `filterRecords()`, so that both show the same.

## Figures and sources

- **No figure without its unit, month, status and source.** `Figure` asks for all of them. In a table the caption or a column says them.
- **Nothing is typed into a page.** Figures, dates, fees and names come from `data/`. A number that must stand in the code, such as a factor, has a source on record, and the page links to it with its page number.
- `citedSource(site, cite)` and `listedSource(site, cite)` in `lib/cites.ts` turn the `cites` of a record into what the components show.
- Averages, shares and changes come from `src/shared/measures.ts`, `change.ts` and `coverage.ts`. They know which months may be added, and give nothing when one is missing. A missing month is never zero.
- Numbers, dates and money are written with `src/shared/format.ts` and `periods.ts`, never with `toFixed()` or `Intl`.
- `today` comes from the request. Never ask the clock.
- What the terms of a source do not allow is not in the data. Do not add it to a text.

## Words

- Plain English, short sentences, sentence case. No dashes between clauses, no exclamation marks, no praise.
- The title of a page states the finding or names the thing. A label says what the reader gets, not how the page works.
- Say what is not known and why: "Not stated" when no source gives it, "not published yet" when it will come.
- Texts of the records are shown as they are. To shorten one, use `firstSentence()` or `shorten()` from `lib/text.ts`.
- The site is no official publication, and no page may sound like one.
- Titles have at most 65 characters and descriptions 20 to 160. Both are different on every address. `toTitle()` and `toDescription()` cut what is too long.

## Tests

The general tests find a new page by themselves: headings, ids, links, titles and sizes of every address, and in a browser accessibility in both themes, 320 px, large text, the security policy, no JavaScript, and that an island draws the same as the worker. Write only what is special about the page:

- `tests/unit/web/pages/<name>.test.ts` opens addresses with `openSite()` from `../site.ts`: every record is there with its sources, each filter and count, nothing found, a wrong value in the address, an id that does not exist. Pass `today` when the page depends on it.
- A test for each `.ts` file with a calculation, against figures from the publisher or worked out by hand.
- `tests/e2e/<name>.spec.ts` is for the browser: the filter while typing, the keyboard, a reload, the way back, no JavaScript. Import `test` from `./fixtures.ts`, which fails on any error in the console.
- Expected values come from `data/`, never from the code under test and never typed in, because the data grows.

```
npm run typecheck
npm run lint
node --test tests/unit/web/pages/<name>.test.ts
npx playwright test tests/e2e/<name>.spec.ts tests/e2e/every-page.spec.ts
npm run check
```

Then look at every state at 1440, 1024, 768, 390 and 320 px, in both themes, without JavaScript, with text at 200% and on paper.

## Limits

A page has at most 200 KB of HTML and takes at most 10 ms to write, also with the larger made-up data of `tests/fixtures/large.ts`. If a page names a source itself, add its id to `namedInPages` there. All scripts that every page loads stay below 40 KB. `node --test tests/unit/web/limits.test.ts` prints the time of each page. `oncePer()` in `src/shared/once.ts` keeps what is worked out from all records.

## Mistakes to avoid

- **Looking up ids from an address with `site.get()`.** It throws. `get()` is for ids in records, `find()` for ids from readers.
- **Sending the whole record to an island.** Its props are part of the page. Send what it shows.
- **A field without a name from `parameters.ts`.** The value would be lost without a script.
- **An `id` twice on a page.** Start the ids of fields with the name of the page or the part.
- **A link in a component with a typed address.** Use a site link, such as `glossary/barrel`. Lint refuses `<a>`.
- **`style="…"`.** The security policy blocks it. Use a class, or an attribute of an SVG element.
- **Sorting in place.** The records are shared by all requests, so copy a list first. `toSorted()` is too new for the oldest browsers.
- **A colour, a line or a shape alone.** Say it in words as well.
- **A list that is cut without a word.** Say how many there are, and lead to the rest.
- **Empty places for later.** Leave a part out until there is something to show.
